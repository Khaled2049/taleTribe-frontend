import { describe, expect, it } from "vitest";
import type { IGuestbookReply } from "@novelsync/story-data-client";
import {
  type ReplyThread,
  indexReplies,
  removeReplySubtree,
  toggleReplyUpvote,
} from "@/lib/guestbookReplies";

const reply = (overrides: Partial<IGuestbookReply> = {}): IGuestbookReply => ({
  id: "a",
  entryId: "post",
  content: "hi",
  authorId: "me",
  authorUsername: "Me",
  parentId: null,
  createdAt: new Date("2026-10-03T12:00:00Z"),
  updatedAt: new Date("2026-10-03T12:00:00Z"),
  upvoteCount: 0,
  downvoteCount: 0,
  userVote: null,
  ...overrides,
});
const ids = (rows: IGuestbookReply[]) => rows.map((row) => row.id);
const loaded = (
  rows: IGuestbookReply[],
  extra: Partial<ReplyThread> = {},
): ReplyThread => ({ replies: rows, totalCount: rows.length, ...extra });

describe("guestbook reply thread helpers", () => {
  it("removes a whole subtree whichever order the rows arrive in", () => {
    const thread = loaded(
      [
        reply({ id: "leaf", parentId: "mid" }),
        reply({ id: "sibling" }),
        reply({ id: "mid", parentId: "a" }),
        reply(),
        reply({ id: "late", parentId: "leaf" }),
      ],
      { totalCount: 12 },
    );
    const withoutA = removeReplySubtree(thread, "a");
    expect(ids(withoutA.replies)).toEqual(["sibling"]);
    expect(withoutA.totalCount).toBe(8);
    expect(ids(removeReplySubtree(thread, "mid").replies)).toEqual([
      "sibling",
      "a",
    ]);
    expect(removeReplySubtree(thread, "missing")).toMatchObject({
      totalCount: 12,
    });
  });

  it("toggles an upvote, clearing a previous downvote", () => {
    expect(toggleReplyUpvote(reply({ upvoteCount: 2 }))).toMatchObject({
      userVote: "up",
      upvoteCount: 3,
    });
    expect(
      toggleReplyUpvote(reply({ userVote: "up", upvoteCount: 1 })),
    ).toMatchObject({ userVote: null, upvoteCount: 0 });
    expect(
      toggleReplyUpvote(reply({ userVote: "down", downvoteCount: 1 })),
    ).toMatchObject({ userVote: "up", upvoteCount: 1, downvoteCount: 0 });
  });

  it("indexes a thread once, keeping the server's order within each level", () => {
    const { roots, childrenOf } = indexReplies([
      reply({ id: "c2", parentId: "a" }),
      reply({ id: "b" }),
      reply({ id: "g", parentId: "c1" }),
      reply({ id: "c1", parentId: "a" }),
      reply(),
      reply({ id: "orphan", parentId: "gone" }),
    ]);
    expect(ids(roots)).toEqual(["b", "a"]);
    expect(ids([...childrenOf("a")])).toEqual(["c2", "c1"]);
    expect(ids([...childrenOf("c1")])).toEqual(["g"]);
    expect(childrenOf("b")).toHaveLength(0);
    expect(childrenOf("b")).toBe(childrenOf("g"));
  });
});
