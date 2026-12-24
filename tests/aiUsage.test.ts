import { describe, expect, it } from "vitest";
import {
  niceTicks,
  summarize,
  utcRange,
  type UsageDay,
} from "../src/lib/aiUsage";

const day = (overrides: Partial<UsageDay>): UsageDay => ({
  day: "2026-10-20",
  platformRequests: 0,
  byokRequests: 0,
  failedRequests: 0,
  unknownUsageRequests: 0,
  credits: 0,
  promptTokens: 0,
  completionTokens: 0,
  activeUsers: 0,
  ...overrides,
});

describe("utcRange", () => {
  it("ends on today's UTC date, whatever the local time zone", () => {
    expect(utcRange(30, new Date("2026-10-22T23:30:00-07:00"))).toEqual({
      from: "2026-09-24",
      to: "2026-10-23",
    });
    expect(utcRange(1, new Date("2026-10-22T00:00:00Z"))).toEqual({
      from: "2026-10-22",
      to: "2026-10-22",
    });
  });
});

describe("summarize", () => {
  it("totals the range and rates failures against platform requests only", () => {
    const totals = summarize([
      day({
        platformRequests: 8,
        byokRequests: 5,
        failedRequests: 2,
        credits: 40,
        promptTokens: 300,
        completionTokens: 100,
      }),
      day({
        platformRequests: 2,
        unknownUsageRequests: 1,
      }),
    ]);
    expect(totals).toMatchObject({
      platformRequests: 10,
      byokRequests: 5,
      credits: 40,
      tokens: 400,
      unknownUsageRequests: 1,
      failureRate: 0.2,
    });
    expect(summarize([day({ byokRequests: 3 })]).failureRate).toBeNull();
  });
});

describe("niceTicks", () => {
  it("steps by 1, 2 or 5 and always reaches the maximum", () => {
    expect(niceTicks(37)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(1400)).toEqual([0, 500, 1000, 1500]);
    expect(niceTicks(0)).toEqual([0, 1]);
  });
});
