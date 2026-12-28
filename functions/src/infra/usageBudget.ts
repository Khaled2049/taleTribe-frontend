/**
 * Per-user daily usage budgets, backed by a transactional counter on the user doc.
 *
 * One generic helper drives every budget so they share the same atomic
 * read-modify-write and fail-closed semantics. Used for the AI quota
 * (chat/generation, consumePlatformDailyQuota in aiSettings.ts), cover images
 * (coverAccess.ts) and book search (searchBooks.ts).
 *
 * The indexing budget left with the Firestore write triggers; embedding is now
 * metered by the agents' outbox consumer against `indexing_usage` in story-data.
 *
 * Each budget stores a usage count + the date it applies to on `users/{uid}`; the
 * count resets the first time it is consumed on a new UTC day.
 */
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import * as logger from "firebase-functions/logger";

interface DailyBudgetSpec {
  /** Numeric usage field on the user doc, e.g. "aiUsage". */
  usageField: string;
  /** ISO date (YYYY-MM-DD) field paired with usageField, e.g. "lastAiUsageDate". */
  dateField: string;
  /** Inclusive daily ceiling. */
  limit: number;
}

/**
 * Units already used today. A missing counter or an earlier date is a fresh day.
 * A counter that is not a whole number of zero or more cannot have come from
 * this module, so it reads as null and the caller refuses the request.
 */
export function usedToday(
  data: Record<string, unknown>,
  spec: Pick<DailyBudgetSpec, "usageField" | "dateField">,
  today: string,
): number | null {
  const usage = data[spec.usageField] ?? 0;
  const date = data[spec.dateField] ?? "";
  if (typeof date !== "string") return null;
  if (typeof usage !== "number" || !Number.isInteger(usage) || usage < 0) return null;
  return date === today ? usage : 0;
}

/** Reads a positive whole-number limit from the environment, or the default. */
export function dailyLimit(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isNaN(parsed) || parsed <= 0 ? fallback : parsed;
}

/**
 * Atomically consume one unit of a daily budget for a user. Returns true if the
 * unit was granted (and recorded), false if the user is already at the limit.
 *
 * Fails CLOSED: if the transaction errors (e.g. Firestore unavailable) we return
 * false so an outage can't hand out unlimited paid work.
 */
export async function consumeDailyBudget(
  userId: string,
  spec: DailyBudgetSpec,
): Promise<boolean> {
  const db = getFirestore();
  const userRef = db.collection("users").doc(userId);
  const today = new Date().toISOString().split("T")[0];

  try {
    return await db.runTransaction(async (tx) => {
      const userSnap = await tx.get(userRef);
      const data = userSnap.data() || {};
      const todayUsage = usedToday(data, spec, today);

      if (todayUsage === null || todayUsage >= spec.limit) {
        return false;
      }

      tx.set(
        userRef,
        {
          [spec.usageField]: todayUsage + 1,
          [spec.dateField]: today,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      return true;
    });
  } catch (error) {
    logger.error("consumeDailyBudget failed", {
      userId,
      usageField: spec.usageField,
      error,
    });
    return false;
  }
}

