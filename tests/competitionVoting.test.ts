import { describe, expect, it } from "vitest";
import {
  DEFAULT_MAX_VOTES_PER_USER,
  getMaxVotesPerUser,
} from "../src/lib/competitionListing";
import type { ICompetition } from "../src/types/ICompetition";

const competition = (
  votingRules?: ICompetition["votingRules"],
): ICompetition =>
  ({ votingRules }) as ICompetition;

describe("getMaxVotesPerUser", () => {
  it("honours positive integer overrides and falls back for missing or invalid values", () => {
    expect(getMaxVotesPerUser(competition())).toBe(DEFAULT_MAX_VOTES_PER_USER);
    expect(getMaxVotesPerUser(competition({}))).toBe(DEFAULT_MAX_VOTES_PER_USER);
    expect(getMaxVotesPerUser(competition({ maxVotesPerUser: 1 }))).toBe(1);
    expect(getMaxVotesPerUser(competition({ maxVotesPerUser: 10 }))).toBe(10);

    for (const bad of [0, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY, "3"]) {
      expect(
        getMaxVotesPerUser(
          competition({ maxVotesPerUser: bad as unknown as number }),
        ),
      ).toBe(DEFAULT_MAX_VOTES_PER_USER);
    }
  });
});
