import { describe, expect, it } from "vitest";
import type { ThreadMessage } from "@assistant-ui/react";
import type { ScenePlan } from "@novelsync/assistant-contracts";
import {
  addBeat,
  approvablePlan,
  beatProgress,
} from "@/components/chat/scenePlan";

const plan: ScenePlan = {
  title: "The letter",
  pointOfView: "Mara",
  targetWords: 600,
  beats: [{ summary: "Opens the drawer." }, { summary: "Reads the letter." }],
  chapter: "One",
  boundChapter: { id: "chapter-1", label: "Chapter 1: One" },
};

const beatPart = (index: number, extra: object) => ({
  type: "tool-call",
  toolName: "draft_plan_beat",
  args: { index, summary: "x" },
  ...extra,
});

describe("approvablePlan", () => {
  it("refuses an empty beat or an out-of-range length, and trims the rest", () => {
    expect(approvablePlan(addBeat(plan))).toEqual({
      problem: expect.stringMatching(/Every beat/),
    });
    expect(approvablePlan({ ...plan, targetWords: 20 })).toHaveProperty(
      "problem",
    );
    const ready = approvablePlan({ ...plan, title: " T ", notes: "  " });
    expect(ready).toEqual({
      plan: { ...plan, title: "T", notes: undefined },
    });
  });
});

describe("scene plan progress", () => {
  it("reads each beat's state from its draft part", () => {
    const content = [
      beatPart(0, { result: { words: 200 } }),
      beatPart(1, { isError: true, result: { code: "x" } }),
      beatPart(2, {}),
      beatPart(9, { result: {} }),
    ] as unknown as ThreadMessage["content"];
    expect(beatProgress(content, 4)).toEqual([
      "written",
      "failed",
      "writing",
      "pending",
    ]);
  });
});
