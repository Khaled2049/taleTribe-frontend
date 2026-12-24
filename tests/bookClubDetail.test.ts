import { describe, expect, it } from "vitest";
import type { IPoll } from "@/types/IClub";
import { tallyVotes } from "@/lib/bookClubDetail";

describe("tallyVotes", () => {
  const vote = (votes: Record<string, number>): IPoll => ({
    id: "p",
    type: "book-selection",
    question: "Next?",
    options: [{ text: "One" }, { text: "Two" }],
    votes,
    createdAt: "",
    creatorId: "owner",
    isActive: true,
  });

  it("counts votes and names the leader", () => {
    expect(tallyVotes(vote({ a: 1, b: 1, c: 0 }))).toEqual({
      counts: [1, 2],
      total: 3,
      leaders: [1],
    });
  });

  it("names every leader of a tie and none before the first vote", () => {
    expect(tallyVotes(vote({ a: 0, b: 1 })).leaders).toEqual([0, 1]);
    expect(tallyVotes(vote({})).leaders).toEqual([]);
  });

  it("moves a pending change of vote instead of counting it twice", () => {
    expect(tallyVotes(vote({ a: 0 }), "a", 1)).toEqual({
      counts: [0, 1],
      total: 1,
      leaders: [1],
    });
  });
});
