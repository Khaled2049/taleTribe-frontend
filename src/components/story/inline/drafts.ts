import {
  LIMITS,
  proposeStoryChangesSchema,
  type StoryChange,
  type AssistantEvent,
  type InlineTarget,
} from "@novelsync/assistant-contracts";
import { objectValue } from "@/components/chat/toolParts";

export type DraftKind = "character" | "place" | "plot";

export function draftPrompt(
  idea: string,
  drafts: StoryChange[],
  feedback: string,
) {
  const prompt = feedback.trim()
    ? JSON.stringify({
        idea: idea.trim(),
        drafts: drafts.map(({ operation, fields, boundChapter }) => ({
          operation,
          fields: boundChapter
            ? { ...fields, chapter: boundChapter.label }
            : fields,
        })),
        revision: feedback.trim(),
      })
    : idea.trim();
  if (prompt.length > LIMITS.messageChars)
    throw new Error(
      "Shorten the description or drafts before sending them for revision.",
    );
  return prompt;
}

// Only display a complete, server-bound proposal for this page.
// Each entry remains local until the writer explicitly saves it.
export function validateDrafts(
  kind: DraftKind,
  changes: StoryChange[],
  target?: InlineTarget,
) {
  const parsed = proposeStoryChangesSchema.safeParse({
    summary: "New drafts",
    changes,
  });
  if (target) {
    const c = changes[0];
    if (
      !parsed.success ||
      changes.length !== 1 ||
      c.operation !== target.kind + ".update" ||
      (target.kind === "event" ? "plot" : target.kind) !== kind ||
      c.entityId !== target.entityId ||
      c.plotLineId !== target.plotLineId ||
      c.baseRevision !== target.revision ||
      !Object.keys(c.fields).length ||
      Object.values(c.fields).some((v) => typeof v === "string" && !v.trim())
    ) {
      throw new Error(
        "Couldn’t verify the edit against the current entry. Check the name and try again.",
      );
    }
    return parsed.data.changes;
  }
  if (
    !parsed.success ||
    changes.some(
      (c) =>
        c.entityId ||
        c.baseRevision !== undefined ||
        (c.operation !== "event.create" && c.plotLineId) ||
        !c.fields.name?.trim() ||
        Object.values(c.fields).some((v) => typeof v === "string" && !v.trim()),
    )
  ) {
    throw new Error(
      "Check the names and fields in your drafts. Each entry needs a name.",
    );
  }
  const valid =
    kind === "plot"
      ? changes.length > 1 &&
        changes[0].operation === "plot.create" &&
        changes
          .slice(1)
          .every(
            (c) =>
              c.operation === "event.create" && c.plotLineId === "new-plot:0",
          )
      : changes.every((c) => c.operation === kind + ".create");
  if (!valid) throw new Error("Try describing only new entries for this page.");
  const names = changes.map(
    (c) => c.operation + ":" + c.fields.name!.trim().toLowerCase(),
  );
  if (new Set(names).size !== names.length)
    throw new Error("Give each draft a distinct name.");
  return parsed.data.changes;
}

export async function readDrafts(
  kind: DraftKind,
  events: AsyncIterable<AssistantEvent>,
  target?: InlineTarget,
) {
  let drafts: StoryChange[] | undefined;
  let approvedForReview = false;
  for await (const event of events) {
    if (event.type === "run.failed") throw new Error(event.message);
    if (
      event.type === "tool.completed" &&
      event.part.name === "propose_story_changes" &&
      objectValue(event.part.result)?.proposalId
    ) {
      const parsed = proposeStoryChangesSchema.safeParse(event.part.arguments);
      if (parsed.success) drafts = parsed.data.changes;
    }
    if (event.type === "approval.requested" && drafts) approvedForReview = true;
    if (
      event.type === "run.completed" &&
      event.finishReason === "tool_calls" &&
      drafts &&
      approvedForReview
    )
      return validateDrafts(kind, drafts, target);
  }
  if (target)
    throw new Error(
      "No edit was prepared. Try describing one specific change.",
    );
  throw new Error(
    kind === "plot"
      ? "Try describing one new plot line with up to four events."
      : "No draft was ready. Try describing up to five new entries with distinct names.",
  );
}
