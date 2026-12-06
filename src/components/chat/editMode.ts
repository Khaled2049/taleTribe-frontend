import type {
  EditMode,
  ProposeEditorEditArgs,
} from "@novelsync/assistant-contracts";

export const EDIT_MODE_LABEL: Record<EditMode, string> = {
  ask: "Ask",
  auto: "Auto",
  read_only: "Read only",
};

export const EDIT_MODE_REPLY: Record<EditMode, string> = {
  ask: "I’ll ask before changing anything.",
  auto: "Small edits in the open chapter will save without asking; you can rewind them. Everything else still asks.",
  read_only: "Read only: I won’t propose any changes, only answer and suggest.",
};

// A Map, so a name like "constructor" finds nothing inherited.
const NAMES = new Map<string, EditMode>([
  ["ask", "ask"],
  ["auto", "auto"],
  ["read", "read_only"],
  ["readonly", "read_only"],
  ["read-only", "read_only"],
  ["read_only", "read_only"],
]);

export function editModeFromName(name: string): EditMode | null {
  return NAMES.get(name.trim().toLowerCase()) ?? null;
}

export function nextEditMode(mode: EditMode): EditMode {
  return mode === "ask" ? "auto" : mode === "auto" ? "read_only" : "ask";
}

/** The most an auto-applied edit may remove, and insert. */
export const AUTO_APPLY_MAX_CHARS = 600;

/**
 * Whether an editor edit may save without the writer's click: one small
 * replacement in the open draft chapter that the bridge's own checks accept.
 */
export function autoApplyEligible(
  proposal: ProposeEditorEditArgs | null,
  editor: {
    activeChapterId: string | null;
    released: boolean;
    checkOk: boolean;
  },
): boolean {
  const op = proposal?.operations.length === 1 ? proposal.operations[0] : null;
  return Boolean(
    proposal &&
    op?.type === "replace" &&
    proposal.chapterId === editor.activeChapterId &&
    !editor.released &&
    editor.checkOk &&
    op.originalText.length <= AUTO_APPLY_MAX_CHARS &&
    op.replacementText.length <= AUTO_APPLY_MAX_CHARS,
  );
}
