import { describe, expect, it } from "vitest";
import type { IGuestbookEntry } from "../packages/story-data-client/src/types/IGuestbookEntry";
import { toSigners } from "../src/lib/guestbookSigners";

const OWNER = "owner-uid";
const VIEWER = "viewer-uid";
let seq = 0;

const entry = (
  authorId: string,
  authorUsername: string,
  createdAt: Date = new Date(Date.now() - seq * 1000),
): IGuestbookEntry => ({
  id: `entry-${seq++}`,
  ownerId: OWNER,
  content: "hi",
  createdAt,
  authorId,
  authorUsername,
  commentCount: 0,
  upvoteCount: 0,
  downvoteCount: 0,
});

describe("toSigners", () => {
  it("collapses repeat signers, keeps newest timestamp, and preserves newest-first order", () => {
    const newest = new Date("2026-08-26T12:00:00Z");
    const older = new Date("2026-01-01T00:00:00Z");
    const signers = toSigners(
      [
        entry("a", "ana", newest),
        entry("b", "bo"),
        entry("a", "ana", older),
        entry("b", "bo"),
        entry("b", "bo"),
      ],
      new Set([OWNER]),
    );
    expect(signers.map((s) => s.id)).toEqual(["a", "b"]);
    expect(signers[0].posts).toBe(2);
    expect(signers[0].latest).toBe(newest);
    expect(signers[1].posts).toBe(3);
  });

  it("excludes specified ids, missing author ids, and handles empty input", () => {
    const signers = toSigners(
      [entry(OWNER, "owner"), entry(VIEWER, "me"), entry("", "ghost"), entry("a", "ana")],
      new Set([OWNER, VIEWER]),
    );
    expect(signers.map((s) => s.id)).toEqual(["a"]);
    expect(toSigners([], new Set([OWNER]))).toEqual([]);
  });
});
