/**
 * Storage rules tests. Like the Firestore ones, these need a running emulator:
 *
 *     firebase emulators:exec --only firestore,storage "yarn test:rules"
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  RulesTestEnvironment,
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import { getBytes, listAll, ref, uploadBytes } from "firebase/storage";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const OWNER = "owner-uid";
const STRANGER = "stranger-uid";
const FOLDERS = [
  "book-covers",
  "chapter-images",
  "character-art",
  "place-images",
  "profile-images",
];
const png = { contentType: "image/png" };

const [host, port] = (
  process.env.FIREBASE_STORAGE_EMULATOR_HOST ?? "127.0.0.1:9199"
).split(":");

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "rules-test",
    storage: {
      rules: readFileSync(resolve(__dirname, "../../storage.rules"), "utf8"),
      host,
      port: Number(port),
    },
  });
});

afterAll(() => env?.cleanup());
beforeEach(() => env.clearStorage());

const as = (uid: string | null) =>
  (uid
    ? env.authenticatedContext(uid)
    : env.unauthenticatedContext()
  ).storage();

describe.each(FOLDERS)("%s", (folder) => {
  const path = `${folder}/${OWNER}/story-1/image.png`;

  it("lets the owner upload and anyone open the image", async () => {
    await assertSucceeds(
      uploadBytes(ref(as(OWNER), path), new Uint8Array([1]), png),
    );
    await assertSucceeds(getBytes(ref(as(null), path)));
  });

  it("refuses everyone a listing", async () => {
    for (const uid of [null, STRANGER, OWNER]) {
      await assertFails(listAll(ref(as(uid), folder)));
      await assertFails(listAll(ref(as(uid), `${folder}/${OWNER}`)));
      await assertFails(listAll(ref(as(uid), `${folder}/${OWNER}/story-1`)));
    }
  });

  it("refuses an upload into another member's folder", async () => {
    await assertFails(
      uploadBytes(ref(as(STRANGER), path), new Uint8Array([1]), png),
    );
  });
});
