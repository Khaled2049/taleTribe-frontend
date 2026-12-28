/** Who may generate a cover image, and how many a day. Every cover is paid for by the platform. */
import { consumeDailyBudget, dailyLimit } from "../infra/usageBudget";
import { AI_SUSPENDED_MESSAGE, getAiSuspension, suspensionBlocks } from "./aiSuspension";

export const DEFAULT_COVER_IMAGES_PER_DAY = 10;

export type CoverAccess = { allowed: true } | { allowed: false; status: number; error: string };

const live = { getAiSuspension, consumeDailyBudget };

/** Checks the off switch, then suspension, then spends one unit of the daily limit. */
export async function checkCoverAccess(
  userId: string,
  env: NodeJS.ProcessEnv = process.env,
  deps: typeof live = live,
): Promise<CoverAccess> {
  if (env.COVER_GENERATION_ENABLED === "false") {
    return { allowed: false, status: 503, error: "Cover generation is turned off right now. You can still upload a cover." };
  }
  // A member's own key is never used for covers, so either suspension scope applies.
  if (suspensionBlocks(await deps.getAiSuspension(userId), false)) {
    return { allowed: false, status: 403, error: AI_SUSPENDED_MESSAGE };
  }
  const limit = dailyLimit(env.MAX_COVER_IMAGES_PER_DAY, DEFAULT_COVER_IMAGES_PER_DAY);
  const allowed = await deps.consumeDailyBudget(userId, {
    usageField: "coverUsage",
    dateField: "lastCoverUsageDate",
    limit,
  });
  return allowed
    ? { allowed: true }
    : { allowed: false, status: 429, error: `Daily cover limit (${limit}) reached. Try again tomorrow.` };
}
