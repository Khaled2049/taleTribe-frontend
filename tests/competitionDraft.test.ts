import { describe, expect, it } from "vitest";
import {
  amountOrNull,
  emptyFormState,
  parseAmount,
  publishBlockers,
  toDraftInput,
  type CompetitionFormState,
} from "../src/lib/competitionDraft";

const filled = (overrides: Partial<CompetitionFormState> = {}) => ({
  ...emptyFormState(),
  title: "The Vellum Prize",
  description: "Write something worth reading.",
  category: "Fantasy",
  prizeAmount: "1000",
  ...overrides,
});

describe("competitionDraft", () => {
  it("distinguishes blank, unparseable, zero, and comma-formatted amounts", () => {
    expect(parseAmount("")).toBeUndefined();
    expect(parseAmount("   ")).toBeUndefined();
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("1,000")).toBe("1000000000000000000000");

    expect(amountOrNull("")).toBeNull();
    expect(amountOrNull("nope")).toBeNull();
    expect(amountOrNull("0")).toBeNull();
    expect(amountOrNull("1,000")).toBe("1000000000000000000000");
  });

  it("reports unreadable, zero, and valid comma-formatted prize/fee blockers", () => {
    expect(publishBlockers(filled({ prizeAmount: "1,000" }))).toEqual([]);
    expect(publishBlockers(filled({ prizeAmount: "lots" }))).toContain(
      "The prize amount isn't a number",
    );
    expect(publishBlockers(filled({ entryFee: "some" }))).toContain(
      "The entry fee isn't a number",
    );
    expect(publishBlockers(filled({ prizeAmount: "0" }))).toContain(
      "The prize must be greater than zero",
    );
  });

  it("catches an impossible schedule and enforces the 1-hour voting window", () => {
    const start = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 16);
    const before = new Date(Date.now() + 864e5).toISOString().slice(0, 16);
    expect(publishBlockers(filled({ startDate: start, deadline: before }))).toContain(
      "Submissions must close after the start date",
    );

    const deadline = new Date(Date.now() + 864e5);
    const tooSoon = new Date(deadline.getTime() + 60_000);
    expect(
      publishBlockers(
        filled({
          deadline: deadline.toISOString().slice(0, 16),
          votingDeadline: tooSoon.toISOString().slice(0, 16),
        }),
      ),
    ).toContain("Voting must stay open at least an hour after submissions close");
  });

  it("omits unparseable amounts in toDraftInput", () => {
    expect(
      toDraftInput(filled({ prizeAmount: "lots" }), undefined, "me").prizeAmount,
    ).toBeUndefined();
    expect(
      toDraftInput(filled({ prizeAmount: "1,000" }), "comp_1", "me"),
    ).toMatchObject({
      competitionId: "comp_1",
      prizeAmount: "1000000000000000000000",
    });
  });
});
