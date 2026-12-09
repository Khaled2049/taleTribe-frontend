import type { ThreadMessage } from "@assistant-ui/react";
import {
  LIMITS,
  scenePlanSchema,
  type ScenePlan,
} from "@novelsync/assistant-contracts";
import { objectValue } from "./toolParts";

export type BeatStatus = "pending" | "writing" | "written" | "failed";

/** Beat edits keep the list within the agent's bounds, so approval never fails on shape. */
export function withBeat(plan: ScenePlan, index: number, summary: string) {
  return {
    ...plan,
    beats: plan.beats.map((beat, i) => (i === index ? { summary } : beat)),
  };
}

export function addBeat(plan: ScenePlan): ScenePlan {
  if (plan.beats.length >= LIMITS.planBeats) return plan;
  return { ...plan, beats: [...plan.beats, { summary: "" }] };
}

export function removeBeat(plan: ScenePlan, index: number): ScenePlan {
  if (plan.beats.length <= 1) return plan;
  return { ...plan, beats: plan.beats.filter((_, i) => i !== index) };
}

export function moveBeat(plan: ScenePlan, index: number, by: -1 | 1) {
  const target = index + by;
  if (target < 0 || target >= plan.beats.length) return plan;
  const beats = [...plan.beats];
  [beats[index], beats[target]] = [beats[target], beats[index]];
  return { ...plan, beats };
}

/** The plan to send on approval, trimmed and validated, or the reason it can't go. */
export function approvablePlan(
  plan: ScenePlan,
): { plan: ScenePlan } | { problem: string } {
  const cleaned = {
    ...plan,
    title: plan.title.trim(),
    pointOfView: plan.pointOfView?.trim() || undefined,
    notes: plan.notes?.trim() || undefined,
    beats: plan.beats.map((beat) => ({ summary: beat.summary.trim() })),
  };
  if (cleaned.beats.some((beat) => !beat.summary))
    return { problem: "Every beat needs a line saying what happens." };
  if (!cleaned.title) return { problem: "The scene needs a title." };
  const parsed = scenePlanSchema.safeParse(cleaned);
  if (!parsed.success)
    return {
      problem: `Keep the length between ${LIMITS.planMinWords} and ${LIMITS.planMaxWords.toLocaleString()} words, and each line short.`,
    };
  return { plan: parsed.data };
}

/** Progress of each beat, read from the `draft_plan_beat` parts of this message. */
export function beatProgress(
  content: ThreadMessage["content"],
  count: number,
): BeatStatus[] {
  const statuses: BeatStatus[] = Array.from({ length: count }, () => "pending");
  for (const part of content) {
    if (part.type !== "tool-call" || part.toolName !== "draft_plan_beat")
      continue;
    const index = objectValue(part.args)?.index;
    if (typeof index !== "number" || index < 0 || index >= count) continue;
    statuses[index] = part.isError
      ? "failed"
      : part.result !== undefined
        ? "written"
        : "writing";
  }
  return statuses;
}

/** The message that asks the assistant to record an approved plan as a plot event. */
export function plotEventPrompt(plan: ScenePlan): string {
  const beats = plan.beats
    .map((beat, index) => `${index + 1}. ${beat.summary}`)
    .join("\n");
  return [
    `Add the scene “${plan.title}” to the plot as a plot event in ${plan.boundChapter.label}.`,
    plan.pointOfView ? `Point of view: ${plan.pointOfView}.` : null,
    `What happens:\n${beats}`,
  ]
    .filter(Boolean)
    .join("\n");
}
