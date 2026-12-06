import { describe, expect, it } from "vitest";
import type { ProposeEditorEditArgs } from "@novelsync/assistant-contracts";
import {
  AUTO_APPLY_MAX_CHARS,
  autoApplyEligible,
  editModeFromName,
  nextEditMode,
} from "@/components/chat/editMode";
import { parseModeCommand } from "@/components/chat/slashCommands";

const edit = (
  originalText: string,
  replacementText: string,
): ProposeEditorEditArgs => ({
  chapterId: "ch-1",
  baseRevision: 3,
  baseDocumentVersion: 8,
  summary: "Tighten.",
  operations: [
    {
      type: "replace",
      from: 1,
      to: 1 + originalText.length,
      originalText,
      replacementText,
    },
  ],
});
const open = { activeChapterId: "ch-1", released: false, checkOk: true };

describe("auto-apply eligibility", () => {
  it("allows one small replacement in the open draft chapter", () => {
    expect(
      autoApplyEligible(edit("Brass polish.", "Polished brass."), open),
    ).toBe(true);
  });

  it("asks for anything riskier", () => {
    const long = "x".repeat(AUTO_APPLY_MAX_CHARS + 1);
    expect(autoApplyEligible(edit(long, "short"), open)).toBe(false);
    expect(autoApplyEligible(edit("short", long), open)).toBe(false);
    expect(autoApplyEligible(edit("a", "b"), { ...open, released: true })).toBe(
      false,
    );
    expect(
      autoApplyEligible(edit("a", "b"), { ...open, activeChapterId: "ch-2" }),
    ).toBe(false);
    expect(autoApplyEligible(edit("a", "b"), { ...open, checkOk: false })).toBe(
      false,
    );
    expect(autoApplyEligible(null, open)).toBe(false);
    const insert: ProposeEditorEditArgs = {
      ...edit("a", "b"),
      operations: [{ type: "insert", at: 1, text: "More." }],
    };
    expect(autoApplyEligible(insert, open)).toBe(false);
  });
});

describe("/mode", () => {
  it("parses the command and its names", () => {
    expect(parseModeCommand(" /MODE ")).toBe("");
    expect(parseModeCommand("/mode read")).toBe("read");
    expect(parseModeCommand("/modes")).toBeNull();
    expect(editModeFromName("Read-only")).toBe("read_only");
    expect(editModeFromName("AUTO")).toBe("auto");
    expect(editModeFromName("yolo")).toBeNull();
    for (const inherited of ["constructor", "toString", "__proto__"])
      expect(editModeFromName(inherited)).toBeNull();
  });

  it("cycles ask, auto, read only", () => {
    expect([
      nextEditMode("ask"),
      nextEditMode("auto"),
      nextEditMode("read_only"),
    ]).toEqual(["auto", "read_only", "ask"]);
  });
});
