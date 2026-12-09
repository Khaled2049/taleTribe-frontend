import type { PickableModel } from "./assistantModels";

/** Past this share of the window the meter suggests `/compact`. */
export const COMPACT_SUGGEST_AT = 0.7;

export type ContextReading = {
  tokens: number;
  window: number;
  percent: number;
  high: boolean;
};

/** How full the last run's prompt was against the model's input window. */
export function contextReading(
  lastPromptTokens: number | null | undefined,
  contextWindow: number | null | undefined,
): ContextReading | null {
  if (!lastPromptTokens || !contextWindow || contextWindow <= 0) return null;
  const share = lastPromptTokens / contextWindow;
  return {
    tokens: lastPromptTokens,
    window: contextWindow,
    percent: Math.min(100, Math.max(1, Math.round(share * 100))),
    high: share >= COMPACT_SUGGEST_AT,
  };
}

export function windowOf(
  models: readonly PickableModel[],
  id: string | null,
): number | null {
  return models.find((model) => model.id === id)?.contextWindow ?? null;
}

const compact = new Intl.NumberFormat("en", { notation: "compact" });

export function contextTitle(reading: ContextReading): string {
  const base = `The last reply used ${compact.format(reading.tokens)} of this model’s ${compact.format(reading.window)} tokens: story context, memory and recent messages.`;
  return reading.high
    ? `${base} Type /compact to fold older messages into a summary.`
    : base;
}
