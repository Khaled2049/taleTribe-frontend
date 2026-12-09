/** Firebase Function for the AI credit balance display. Credits come only from creditProxy's INITIAL_CREDITS grant. */
import { onRequest } from "firebase-functions/v2/https";
import * as logger from "firebase-functions/logger";
import { requireAuth } from "../infra/authService";
import { callAgentPath } from "../agent/client";
import { corsMiddlewareWithMaxAge } from "../infra/corsConfig";

/** Pull `available_credits` out of the agent's `{success,data,error}` envelope. */
function extractBalance(envelope: unknown): number {
  const data = (envelope as { data?: { available_credits?: unknown } })?.data;
  const credits = data?.available_credits;
  return typeof credits === "number" ? credits : 0;
}

/**
 * GET /getCreditBalance
 * Returns the authenticated user's platform AI credit balance.
 * Response: { availableCredits: number }
 */
const handleGetCreditBalance = requireAuth(async (_request, response, userId, idToken) => {
  try {
    const result = await callAgentPath(
      "/credits/balance",
      { user_id: userId },
      idToken,
    );
    if (!result.success) {
      logger.error("Credit balance lookup failed", {
        userId,
        error: result.error,
        errorCode: result.errorCode,
      });
      response.status(502).json({ error: "Failed to fetch credit balance" });
      return;
    }
    response.status(200).json({ availableCredits: extractBalance(result.data) });
  } catch (error) {
    logger.error("Error fetching credit balance", { userId, error });
    response.status(500).json({ error: "Failed to fetch credit balance" });
  }
});

export const getCreditBalance = onRequest({ invoker: "public" }, (request, response) => {
  corsMiddlewareWithMaxAge(request, response, () => handleGetCreditBalance(request, response));
});
