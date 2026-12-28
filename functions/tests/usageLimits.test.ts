import { strict as assert } from "node:assert";
import { test } from "node:test";
import { checkCoverAccess, DEFAULT_COVER_IMAGES_PER_DAY } from "../src/domain/coverAccess";
import type { AiSuspension } from "../src/domain/aiSuspension";
import { dailyLimit, usedToday } from "../src/infra/usageBudget";

const today = "2026-12-28";
const spec = { usageField: "aiUsage", dateField: "lastAiUsageDate" };

test("usage counts only for the day it was recorded", () => {
  assert.equal(usedToday({}, spec, today), 0);
  assert.equal(usedToday({ aiUsage: 7, lastAiUsageDate: today }, spec, today), 7);
  assert.equal(usedToday({ aiUsage: 7, lastAiUsageDate: "2026-12-27" }, spec, today), 0);
});

test("a counter this module could not have written is refused", () => {
  for (const aiUsage of [-1e9, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, "3", {}]) {
    assert.equal(usedToday({ aiUsage, lastAiUsageDate: today }, spec, today), null, String(aiUsage));
  }
  assert.equal(usedToday({ aiUsage: 1, lastAiUsageDate: 5 }, spec, today), null);
});

test("a missing or invalid limit falls back to the default", () => {
  assert.equal(dailyLimit("25", 10), 25);
  for (const raw of [undefined, "", "abc", "0", "-5"]) assert.equal(dailyLimit(raw, 10), 10);
});

function coverDeps(suspension: AiSuspension | null, granted: boolean) {
  const spent: Array<{ userId: string; limit: number }> = [];
  return {
    spent,
    getAiSuspension: async () => suspension,
    consumeDailyBudget: async (userId: string, budget: { limit: number }) => {
      spent.push({ userId, limit: budget.limit });
      return granted;
    },
  };
}

test("a cover spends one unit of the member's daily limit", async () => {
  const deps = coverDeps(null, true);
  assert.deepEqual(await checkCoverAccess("u1", {}, deps), { allowed: true });
  assert.deepEqual(deps.spent, [{ userId: "u1", limit: DEFAULT_COVER_IMAGES_PER_DAY }]);
});

test("a cover over the daily limit is refused with 429", async () => {
  const result = await checkCoverAccess("u1", { MAX_COVER_IMAGES_PER_DAY: "2" }, coverDeps(null, false));
  assert.equal(result.allowed, false);
  assert.equal(!result.allowed && result.status, 429);
});

test("either suspension scope refuses covers without spending", async () => {
  for (const scope of ["platform", "all"] as const) {
    const deps = coverDeps({ scope, reason: null, suspendedBy: null, suspendedAt: null }, true);
    const result = await checkCoverAccess("u1", {}, deps);
    assert.equal(!result.allowed && result.status, 403, scope);
    assert.deepEqual(deps.spent, []);
  }
});

test("the off switch refuses covers without spending", async () => {
  const deps = coverDeps(null, true);
  const result = await checkCoverAccess("u1", { COVER_GENERATION_ENABLED: "false" }, deps);
  assert.equal(!result.allowed && result.status, 503);
  assert.deepEqual(deps.spent, []);
});
