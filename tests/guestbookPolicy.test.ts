import { describe, expect, it } from "vitest";
import { GuestbookPolicy, canPostOnWall } from "../src/lib/guestbookPolicy";

const OWNER = "user_owner";
const FOLLOWER = "user_follower";
const FOLLOWED = "user_followed";
const MUTUAL = "user_mutual";
const STRANGER = "user_stranger";

const VIEWERS: Record<string, { following: string[]; followers: string[] }> = {
  [OWNER]: { following: [], followers: [] },
  [FOLLOWER]: { following: [OWNER], followers: [] },
  [FOLLOWED]: { following: [], followers: [OWNER] },
  [MUTUAL]: { following: [OWNER], followers: [OWNER] },
  [STRANGER]: { following: [], followers: [] },
};

const MATRIX: Record<GuestbookPolicy, Record<string, boolean>> = {
  everyone: { [OWNER]: true, [FOLLOWER]: true, [FOLLOWED]: true, [MUTUAL]: true, [STRANGER]: true },
  followers: { [OWNER]: true, [FOLLOWER]: true, [FOLLOWED]: false, [MUTUAL]: true, [STRANGER]: false },
  following: { [OWNER]: true, [FOLLOWER]: false, [FOLLOWED]: true, [MUTUAL]: true, [STRANGER]: false },
  mutuals: { [OWNER]: true, [FOLLOWER]: false, [FOLLOWED]: false, [MUTUAL]: true, [STRANGER]: false },
  nobody: { [OWNER]: true, [FOLLOWER]: false, [FOLLOWED]: false, [MUTUAL]: false, [STRANGER]: false },
};

const check = (policy: unknown, viewerId: string | null) =>
  canPostOnWall({
    policy,
    ownerId: OWNER,
    viewerId,
    viewerFollowing: viewerId ? VIEWERS[viewerId].following : [],
    viewerFollowers: viewerId ? VIEWERS[viewerId].followers : [],
  });

describe("canPostOnWall", () => {
  it("enforces the policy matrix for every viewer relationship", () => {
    for (const [policy, expectations] of Object.entries(MATRIX)) {
      for (const [viewerId, expected] of Object.entries(expectations)) {
        expect(check(policy, viewerId), `${policy}:${viewerId}`).toBe(expected);
      }
      expect(check(policy, null), `${policy}:signed-out`).toBe(false);
    }
  });

  it("treats absent or unrecognised policies as everyone", () => {
    expect(check(undefined, STRANGER)).toBe(true);
    expect(check(null, STRANGER)).toBe(true);
    expect(check("banana", STRANGER)).toBe(true);
  });
});
