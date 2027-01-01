import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { UserRecord } from "firebase-admin/auth";
import { ensureInvitedAccount, withMemberClaim } from "../src/infra/invitedAccount";

type Account = Partial<UserRecord> & { uid: string };

/** Records every change made to Firebase Auth, in order. */
function fakeAuth(existing?: Account, lookupError?: string) {
  const calls: [string, ...unknown[]][] = [];
  const record = (name: string, result?: unknown) => async (...args: unknown[]) => {
    calls.push([name, ...args]);
    return result;
  };
  const auth = {
    getUserByEmail: async (email: string) => {
      assert.equal(email, "ada@example.com");
      if (lookupError || !existing) {
        throw Object.assign(new Error("lookup"), { code: lookupError ?? "auth/user-not-found" });
      }
      return { disabled: false, emailVerified: false, providerData: [], ...existing };
    },
    createUser: record("createUser", { uid: "new" }),
    updateUser: record("updateUser"),
    deleteUser: record("deleteUser"),
    setCustomUserClaims: record("setCustomUserClaims"),
    revokeRefreshTokens: record("revokeRefreshTokens"),
  } as unknown as Parameters<typeof ensureInvitedAccount>[0];
  return { auth, calls };
}

describe("ensureInvitedAccount", () => {
  it("creates a member account under the lowercase email", async () => {
    const { auth, calls } = fakeAuth();
    assert.equal(await ensureInvitedAccount(auth, " Ada@Example.com "), "new");
    assert.deepEqual(calls, [
      ["createUser", { email: "ada@example.com", emailVerified: false }],
      ["setCustomUserClaims", "new", { member: true }],
    ]);
  });

  it("replaces an unverified account that is not a member", async () => {
    const { auth, calls } = fakeAuth({ uid: "earlier" });
    assert.equal(await ensureInvitedAccount(auth, "ada@example.com"), "new");
    assert.deepEqual(calls.map(([name]) => name), ["deleteUser", "createUser", "setCustomUserClaims"]);
    assert.equal(calls[0][1], "earlier");
  });

  it("locks out earlier credentials on a verified account that is not a member", async () => {
    const { auth, calls } = fakeAuth({
      uid: "known",
      emailVerified: true,
      customClaims: { beta: true },
      providerData: [{ providerId: "password" }, { providerId: "google.com" }] as UserRecord["providerData"],
    });
    assert.equal(await ensureInvitedAccount(auth, "ada@example.com"), "known");
    assert.deepEqual(calls.map(([name]) => name), ["updateUser", "revokeRefreshTokens", "setCustomUserClaims"]);
    const update = calls[0][2] as { password: string; providersToUnlink: string[] };
    assert.ok(update.password.length >= 40);
    assert.deepEqual(update.providersToUnlink, ["google.com"]);
    assert.deepEqual(calls[2], ["setCustomUserClaims", "known", { beta: true, member: true }]);
  });

  it("leaves members and admins signed in", async () => {
    for (const customClaims of [{ member: true }, { admin: true }]) {
      const { auth, calls } = fakeAuth({ uid: "known", customClaims });
      assert.equal(await ensureInvitedAccount(auth, "ada@example.com"), "known");
      assert.deepEqual(calls, [["setCustomUserClaims", "known", { ...customClaims, member: true }]]);
    }
  });

  it("refuses a disabled account without changing it", async () => {
    const { auth, calls } = fakeAuth({ uid: "banned", disabled: true });
    await assert.rejects(ensureInvitedAccount(auth, "ada@example.com"), /disabled/);
    assert.deepEqual(calls, []);
  });

  it("does not treat a failed lookup as a free email", async () => {
    const { auth, calls } = fakeAuth(undefined, "auth/internal-error");
    await assert.rejects(ensureInvitedAccount(auth, "ada@example.com"));
    assert.deepEqual(calls, []);
  });
});

describe("withMemberClaim", () => {
  it("keeps other claims", () => {
    assert.deepEqual(withMemberClaim({ admin: true }), { admin: true, member: true });
    assert.deepEqual(withMemberClaim(undefined), { member: true });
  });
});
