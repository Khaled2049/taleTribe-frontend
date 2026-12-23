import { describe, expect, it } from "vitest";
import type { ThreadMessage } from "@assistant-ui/react";
import type { ScenePlan } from "@novelsync/assistant-contracts";
import {
  addBeat,
  approvablePlan,
  beatProgress,
  moveBeat,
  plotEventPrompt,
  removeBeat,
  withBeat,
} from "@/components/chat/scenePlan";
import { parsePlanCommand } from "@/components/chat/slashCommands";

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

describe("scene plan edits", () => {
  it("rewords, adds, removes and reorders beats within bounds", () => {
    expect(withBeat(plan, 1, "Burns it.").beats[1].summary).toBe("Burns it.");
    expect(moveBeat(plan, 0, 1).beats.map((b) => b.summary)).toEqual([
      "Reads the letter.",
      "Opens the drawer.",
    ]);
    expect(moveBeat(plan, 0, -1)).toBe(plan);
    const one = removeBeat(plan, 0);
    expect(removeBeat(one, 0)).toBe(one);
    let full = plan;
    for (let i = 0; i < 10; i++) full = addBeat(full);
    expect(full.beats).toHaveLength(6);
  });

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

  it("asks for a plot event naming the chapter and beats", () => {
    const prompt = plotEventPrompt(plan);
    expect(prompt).toContain("plot event in Chapter 1: One");
    expect(prompt).toContain("2. Reads the letter.");
  });

  it("parses /plan as a whole word", () => {
    expect(parsePlanCommand(" /PLAN ")).toBe("");
    expect(parsePlanCommand("/plan  the storm ")).toBe("the storm");
    expect(parsePlanCommand("/planet")).toBeNull();
  });
});
