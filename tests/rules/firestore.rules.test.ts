/**
 * Firestore rules tests for what is left in Firestore after the PostgreSQL
 * cutover: AI chat transcripts, book club chat, the user document, the client
 * rate-limit counters, and MCP access requests.
 *
 * The important assertions here are the negative ones. Firestore is
 * default-deny, so the collections that moved to story-data need no rules at
 * all — but a stray `match` added later would silently reopen them, and these
 * tests are what would catch that.
 *
 * Requires a running Firestore emulator:
 *
 *     firebase emulators:start --only firestore
 *     yarn test:rules
 *
 * Deliberately NOT part of `yarn test` — that runs with no emulator, and a
 * suite that silently passes when its dependency is missing is worse than none.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  deleteDoc,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const OWNER = "owner-uid";
const STRANGER = "stranger-uid";
const STORY = "story-1";
const CHAT = "chat-1";

// `firebase emulators:exec` sets this when the ports are not the defaults.
const [host, port] = (
  process.env.FIRESTORE_EMULATOR_HOST ?? "127.0.0.1:8080"
).split(":");

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "rules-test",
    firestore: {
      rules: readFileSync(resolve(__dirname, "../../firestore.rules"), "utf8"),
      host,
      port: Number(port),
    },
  });
});

afterAll(() => env?.cleanup());
beforeEach(() => env.clearFirestore());

const as = (uid: string | null) =>
  uid
    ? env.authenticatedContext(uid).firestore()
    : env.unauthenticatedContext().firestore();

describe("the stories path", () => {
  it("refuses a client reading or writing anything under a story", async () => {
    // The assistant keeps no Firestore transcript. Every story-owned domain is
    // in story-data, so the whole subtree is denied rather than scoped.
    const db = as(OWNER);
    await assertFails(
      setDoc(doc(db, "stories", STORY, "chats", CHAT), { userId: OWNER }),
    );
    await assertFails(getDoc(doc(db, "stories", STORY, "chats", CHAT)));
    await assertFails(
      setDoc(doc(db, "stories", STORY, "chats", CHAT, "messages", "m1"), {
        role: "user",
        content: "hi",
      }),
    );
  });

  it("refuses even a pre-existing session seeded behind the rules", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "stories", STORY, "chats", CHAT), {
        userId: OWNER,
      });
    });
    await assertFails(getDoc(doc(as(OWNER), "stories", STORY, "chats", CHAT)));
    await assertFails(
      getDoc(doc(as(STRANGER), "stories", STORY, "chats", CHAT)),
    );
  });
});

describe("the user document", () => {
  it("refuses a client granting itself BYOK or admin", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users", OWNER), { username: "owner" });
    });
    const db = as(OWNER);
    await assertSucceeds(
      setDoc(
        doc(db, "users", OWNER),
        { lastLogin: "2026-12-28T00:00:00.000Z" },
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "users", OWNER),
        { hasCustomAiProvider: true },
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(doc(db, "users", OWNER), { isAdmin: true }, { merge: true }),
    );
    // Zeroing a quota counter would buy unlimited embedding passes.
    await assertFails(
      setDoc(doc(db, "users", OWNER), { indexUsage: 0 }, { merge: true }),
    );
  });

  const signup = {
    email: "owner@example.com",
    createdAt: "2026-12-28T00:00:00.000Z",
    lastLogin: "2026-12-28T00:00:00.000Z",
    isAnonymous: false,
  };

  it("allows the document signup writes, and writing it again", async () => {
    const ref = doc(as(OWNER), "users", OWNER);
    await assertSucceeds(setDoc(ref, signup));
    await assertSucceeds(
      setDoc(ref, { ...signup, lastLogin: "2026-12-29T00:00:00.000Z" }),
    );
  });

  it("allows a sign-in to record the time when no document exists", async () => {
    await assertSucceeds(
      setDoc(
        doc(as(OWNER), "users", OWNER),
        { lastLogin: signup.lastLogin },
        { merge: true },
      ),
    );
  });

  it("refuses creating the document with any server field", async () => {
    const ref = doc(as(OWNER), "users", OWNER);
    for (const extra of [
      { aiUsage: -1e9, lastAiUsageDate: "2026-12-28" },
      { coverUsage: 0 },
      { bookSearchUsage: 0 },
      { hasCustomAiProvider: true },
      { isAdmin: true },
      { somethingNew: "x" },
    ]) {
      await assertFails(setDoc(ref, { ...signup, ...extra }));
    }
  });

  it("refuses adding a server field later", async () => {
    const ref = doc(as(OWNER), "users", OWNER);
    await assertSucceeds(setDoc(ref, signup));
    for (const extra of [{ coverUsage: 0 }, { somethingNew: "x" }]) {
      await assertFails(setDoc(ref, extra, { merge: true }));
    }
  });

  it("refuses wrong types and oversized values", async () => {
    const ref = doc(as(OWNER), "users", OWNER);
    for (const bad of [
      { email: "a".repeat(321) },
      { lastLogin: { nested: true } },
      { isAnonymous: "yes" },
    ]) {
      await assertFails(setDoc(ref, { ...signup, ...bad }));
    }
  });

  it("refuses reading another user's document", async () => {
    await assertFails(getDoc(doc(as(STRANGER), "users", OWNER)));
  });
});

describe("rate limit counters", () => {
  it("allows a monotonic bump on your own bucket but not a reset", async () => {
    const id = `${OWNER}_2026-08-16`;
    const db = as(OWNER);
    await assertSucceeds(
      setDoc(doc(db, "userActivity", id), { userId: OWNER, messageCount: 1 }),
    );
    await assertSucceeds(
      setDoc(
        doc(db, "userActivity", id),
        { userId: OWNER, messageCount: 2 },
        { merge: true },
      ),
    );
    await assertFails(
      setDoc(
        doc(db, "userActivity", id),
        { userId: OWNER, messageCount: 0 },
        { merge: true },
      ),
    );
  });

  it("refuses writing to someone else's bucket", async () => {
    await assertFails(
      setDoc(doc(as(STRANGER), "userActivity", `${OWNER}_2026-08-16`), {
        userId: OWNER,
        messageCount: 1,
      }),
    );
  });
});

describe("MCP access requests", () => {
  it("lets a user request access for themselves and nobody else", async () => {
    await assertSucceeds(
      setDoc(doc(as(OWNER), "mcpAccess", OWNER), {
        status: "requested",
        requestedAt: serverTimestamp(),
      }),
    );
    await assertFails(
      setDoc(doc(as(STRANGER), "mcpAccess", OWNER), {
        status: "requested",
        requestedAt: serverTimestamp(),
      }),
    );
  });

  it("refuses a self-granted status", async () => {
    await assertFails(
      setDoc(doc(as(OWNER), "mcpAccess", OWNER), {
        status: "granted",
        requestedAt: serverTimestamp(),
      }),
    );
  });
});

describe("collections that moved to story-data", () => {
  // Default-deny does the work; these assert nothing has quietly re-opened a
  // path that story-data now owns.
  const denied: [string, string[]][] = [
    ["a story document", ["stories", STORY]],
    ["a chapter", ["stories", STORY, "chapters", "c1"]],
    [
      "a chapter comment",
      ["stories", STORY, "chapters", "c1", "comments", "x"],
    ],
    ["a character", ["stories", STORY, "characters", "x"]],
    ["a competition", ["competitions", "x"]],
    ["a guestbook entry", ["users", OWNER, "guestbook", "x"]],
    ["a public profile", ["publicProfiles", OWNER]],
    ["a token account", ["tokenAccounts", `user:${OWNER}`]],
    ["a ledger transfer", ["ledgerTransfers", "t1"]],
  ];

  for (const [label, path] of denied) {
    it(`refuses a client writing ${label}`, async () => {
      const [collection, ...rest] = path;
      await assertFails(
        setDoc(doc(as(OWNER), collection, ...rest), { anything: true }),
      );
    });
  }

  it("refuses a client deleting a book club record", async () => {
    await assertFails(deleteDoc(doc(as(OWNER), "bookClubs", "club-1")));
  });
});

describe("AI suspensions", () => {
  it("refuses a member reading, lifting or writing their own suspension", async () => {
    const db = as(OWNER);
    await assertFails(getDoc(doc(db, "aiSuspensions", OWNER)));
    await assertFails(deleteDoc(doc(db, "aiSuspensions", OWNER)));
    await assertFails(
      setDoc(doc(db, "aiSuspensions", OWNER), { scope: "platform" }),
    );
    await assertFails(getDoc(doc(db, "aiSuspensionChanges", "c1")));
    await assertFails(getDoc(doc(db, "userBanChanges", "c1")));
  });
});

describe("book club chat", () => {
  const CLUB = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
  const messages = (uid: string | null, club = CLUB) =>
    collection(as(uid), "bookClubs", club, "messages");
  const message = (id: string) => ({
    id,
    content: "hello",
    senderId: OWNER,
    timestamp: serverTimestamp(),
  });

  it("allows the messages the app sends", async () => {
    await assertSucceeds(setDoc(doc(messages(OWNER), "m1"), message("m1")));
    await assertSucceeds(
      setDoc(doc(messages(OWNER), "m2"), {
        ...message("m2"),
        hasSpoiler: true,
        spoilerChapterRange: { start: 2, end: 4 },
      }),
    );
    await assertSucceeds(
      setDoc(doc(messages(OWNER), "m3"), {
        ...message("m3"),
        hasSpoiler: true,
        spoilerChapterRange: { start: 2 },
      }),
    );
  });

  it("allows the app's query, signed in only", async () => {
    const recent = (uid: string | null, count: number) =>
      getDocs(query(messages(uid), orderBy("timestamp", "desc"), limit(count)));
    await assertSucceeds(recent(STRANGER, 50));
    await assertFails(recent(STRANGER, 51));
    await assertFails(recent(null, 50));
    await assertFails(getDocs(messages(STRANGER)));
  });

  it("refuses a message with the wrong shape", async () => {
    const ref = doc(messages(OWNER), "m1");
    const past = Timestamp.fromMillis(0);
    for (const bad of [
      { content: { text: "hello" } },
      { content: "" },
      { content: "a".repeat(2001) },
      { timestamp: "now" },
      { timestamp: past },
      { senderId: STRANGER },
      { id: "other" },
      { sender: "Someone else" },
      { hasSpoiler: "yes" },
      { spoilerChapterRange: { start: 5, end: 1 } },
      { spoilerChapterRange: "all" },
    ]) {
      await assertFails(setDoc(ref, { ...message("m1"), ...bad }));
    }
  });

  it("refuses signed-out senders and invalid club ids", async () => {
    await assertFails(setDoc(doc(messages(null), "m1"), message("m1")));
    await assertFails(
      setDoc(doc(messages(OWNER, "not-a-club"), "m1"), message("m1")),
    );
  });

  it("refuses edits, and deletes by anyone but the sender", async () => {
    const ref = doc(messages(OWNER), "m1");
    await assertSucceeds(setDoc(ref, message("m1")));
    await assertFails(setDoc(ref, { content: "changed" }, { merge: true }));
    await assertFails(deleteDoc(doc(messages(STRANGER), "m1")));
    await assertSucceeds(deleteDoc(ref));
  });

  it("refuses a banned sender, who cannot clear the ban", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "bannedUsers", OWNER), { at: 1 });
    });
    await assertFails(setDoc(doc(messages(OWNER), "m1"), message("m1")));
    await assertFails(getDoc(doc(as(OWNER), "bannedUsers", OWNER)));
    await assertFails(deleteDoc(doc(as(OWNER), "bannedUsers", OWNER)));
  });
});

describe("invites", () => {
  const request = (email: string) => ({
    email,
    status: "pending",
    requestedAt: serverTimestamp(),
    linkSentCount: 0,
  });

  it("accepts a signed-out request for a lowercase email only", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertSucceeds(
      setDoc(doc(db, "invites", "ada@example.com"), request("ada@example.com")),
    );
    await assertFails(
      setDoc(doc(db, "invites", "Bea@example.com"), request("Bea@example.com")),
    );
  });

  it("cannot be created as approved", async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(
      setDoc(doc(db, "invites", "ada@example.com"), {
        ...request("ada@example.com"),
        status: "approved",
      }),
    );
  });
});
