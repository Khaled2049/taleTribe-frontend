/**
 * The browser half of the v1 run request.
 *
 * There is deliberately no `userId` here. The Functions gateway derives it from
 * the verified Firebase token and adds it before forwarding; a browser that
 * sends one is rejected by `extra="forbid"` on the Python side. Keeping the
 * field absent from this type means a caller cannot supply one by accident
 * either.
 *
 * `storyId` is top level rather than nested in `editorContext` because the
 * story is what the run is scoped to and what ownership is checked against —
 * and because `requireStoryOwnership` already reads `request.body.storyId`.
 */
import { z } from "zod";
import {
  ASSISTANT_PROTOCOL_VERSION,
  LIMITS,
  type RunContract,
  type RunRequest as GeneratedRunRequest,
} from "./generated/protocol";

export const selectionSchema = z
  .object({
    from: z.number().int().nonnegative(),
    to: z.number().int().nonnegative(),
    text: z.string().max(LIMITS.selectionChars),
  })
  .strict();

export const editorTextWindowSchema = z
  .object({
    text: z.string().max(LIMITS.editorWindowChars),
    truncated: z.boolean().default(false),
  })
  .strict();

export const replaceOperationSchema = z
  .object({
    type: z.literal("replace").default("replace"),
    from: z.number().int().nonnegative(),
    to: z.number().int().nonnegative(),
    originalText: z.string().min(1).max(LIMITS.selectionChars),
    replacementText: z.string().max(LIMITS.selectionChars).default(""),
  })
  .strict();

export const insertOperationSchema = z
  .object({
    type: z.literal("insert").default("insert"),
    at: z.number().int().nonnegative(),
    text: z.string().min(1).max(LIMITS.selectionChars),
  })
  .strict();

export const proposeEditorEditSchema = z
  .object({
    chapterId: z.string().min(1).max(LIMITS.idChars),
    baseRevision: z.number().int().nonnegative(),
    baseDocumentVersion: z.number().int().nonnegative(),
    summary: z.string().min(1).max(LIMITS.summaryChars),
    operations: z
      .array(
        z.discriminatedUnion("type", [
          replaceOperationSchema,
          insertOperationSchema,
        ]),
      )
      .min(1)
      .max(LIMITS.editOperations),
  })
  .strict();

export const editorApplyResultSchema = z
  .object({
    status: z.enum([
      "saved",
      "applied_local_save_failed",
      "applied_local_save_conflict",
      "stale",
      "invalid",
    ]),
    chapterId: z.string().min(1).max(LIMITS.idChars),
    documentVersion: z.number().int().nonnegative(),
    persistedRevision: z.number().int().nonnegative().nullable().optional(),
  })
  .strict();

export const editorContinuationSchema = z
  .object({
    kind: z.literal("editor_approval").default("editor_approval"),
    previousRunId: z.string().min(1).max(LIMITS.idChars),
    approvalId: z.string().min(1).max(LIMITS.idChars),
    toolCallId: z.string().min(1).max(LIMITS.idChars),
    proposalId: z.string().min(1).max(LIMITS.idChars),
    decision: z.enum([
      "applied",
      "rejected",
      "revision_requested",
      "apply_failed",
    ]),
    proposal: proposeEditorEditSchema,
    result: editorApplyResultSchema.nullable().optional(),
    feedback: z.string().min(1).max(LIMITS.summaryChars).nullable().optional(),
  })
  .strict();

export const STORY_CHANGE_OPERATIONS = [
  "character.create",
  "character.update",
  "place.create",
  "place.update",
  "plot.create",
  "plot.update",
  "event.create",
  "event.update",
  "memory.create",
  "memory.update",
] as const;

// KEEP IN SYNC with MEMORY_SECTIONS / MAX_MEMORY_ENTRY_CHARS in
// taleTribe-agents assistant/protocol.py and story-data story_memory.go.
export const MEMORY_SECTIONS = [
  "rules",
  "world",
  "timeline",
  "style",
  "notes",
] as const;
const MAX_MEMORY_ENTRY_CHARS = 500;

const entityProse = z.string().min(1).max(LIMITS.entityProseChars);

/** Only the fields a change sets; which ones apply depends on the kind. */
export const storyChangeFieldsSchema = z
  .object({
    name: z.string().min(1).max(LIMITS.entityNameChars),
    age: z.number().int().min(0).max(100000),
    soul: entityProse,
    personality: entityProse,
    voice: entityProse,
    backstory: entityProse,
    affiliations: entityProse,
    description: entityProse,
    atmosphere: entityProse,
    geography: entityProse,
    history: entityProse,
    significance: entityProse,
    content: entityProse,
    pacing: z.enum(["slow", "moderate", "fast"]),
    storyBeat: z.enum([
      "exposition",
      "inciting_incident",
      "rising_action",
      "midpoint",
      "climax",
      "falling_action",
      "resolution",
    ]),
    emotionalTone: z.string().min(1).max(LIMITS.entityShortChars),
    characterIds: z
      .array(z.string().min(1).max(LIMITS.idChars))
      .max(LIMITS.eventCharacters),
    locationId: z.string().min(1).max(LIMITS.idChars),
    notes: entityProse,
    chapter: z.string().min(1).max(LIMITS.entityNameChars),
    text: z.string().min(1).max(MAX_MEMORY_ENTRY_CHARS),
    section: z.enum(MEMORY_SECTIONS),
  })
  .partial()
  .strict();

/** A name the model wrote, resolved by the agent. `id` is null for "unassigned". */
export const boundReferenceSchema = z
  .object({
    id: z.string().min(1).max(LIMITS.idChars).nullable().optional(),
    label: z.string().min(1).max(LIMITS.summaryChars),
  })
  .strict();

type StoryChangeField = keyof z.infer<typeof storyChangeFieldsSchema>;

// KEEP IN SYNC with STORY_CHANGE_FIELDS in taleTribe-agents assistant/protocol.py.
export const STORY_CHANGE_FIELDS_BY_KIND: Record<
  "character" | "place" | "plot" | "event" | "memory",
  readonly StoryChangeField[]
> = {
  character: [
    "name",
    "age",
    "soul",
    "personality",
    "voice",
    "backstory",
    "affiliations",
    "notes",
  ],
  place: [
    "name",
    "description",
    "atmosphere",
    "geography",
    "history",
    "significance",
    "notes",
  ],
  plot: ["name", "description"],
  event: [
    "name",
    "content",
    "pacing",
    "storyBeat",
    "emotionalTone",
    "characterIds",
    "locationId",
    "notes",
    "chapter",
  ],
  memory: ["text", "section"],
};

export const storyChangeSchema = z
  .object({
    operation: z.enum(STORY_CHANGE_OPERATIONS),
    entityId: z.string().min(1).max(LIMITS.idChars).optional(),
    plotLineId: z.string().min(1).max(LIMITS.idChars).optional(),
    fields: storyChangeFieldsSchema,
    baseRevision: z.number().int().nonnegative().optional(),
    label: z.string().min(1).max(LIMITS.entityNameChars),
    boundChapter: boundReferenceSchema.optional(),
  })
  .strict()
  // A field the kind does not own would be shown on the card and then dropped
  // or refused on save, so the proposal is not reviewable as drafted.
  .superRefine((change, ctx) => {
    const kind = change.operation.split(".")[0] as "character";
    const allowed: readonly string[] = STORY_CHANGE_FIELDS_BY_KIND[kind];
    for (const field of Object.keys(change.fields)) {
      if (!allowed.includes(field)) {
        ctx.addIssue({
          code: "custom",
          path: ["fields", field],
          message: `${kind} changes cannot set ${field}`,
        });
      }
    }
    // The browser saves the bound ids, so a name without its binding is unsavable.
    if ((change.fields.chapter === undefined) !== !change.boundChapter) {
      ctx.addIssue({
        code: "custom",
        path: ["boundChapter"],
        message: "boundChapter goes with chapter, and only with it",
      });
    }
  });

export const proposeStoryChangesSchema = z
  .object({
    summary: z.string().min(1).max(LIMITS.summaryChars),
    reason: z.string().min(1).max(LIMITS.summaryChars).optional(),
    changes: z.array(storyChangeSchema).min(1).max(LIMITS.storyChanges),
  })
  .strict();

export const storyChangeResultSchema = z
  .object({
    index: z.number().int().nonnegative(),
    status: z.enum(["applied", "stale", "failed", "skipped"]),
    entityId: z.string().min(1).max(LIMITS.idChars).optional(),
  })
  .strict();

export const entityContinuationSchema = z
  .object({
    kind: z.literal("entity_approval"),
    previousRunId: z.string().min(1).max(LIMITS.idChars),
    approvalId: z.string().min(1).max(LIMITS.idChars),
    toolCallId: z.string().min(1).max(LIMITS.idChars),
    proposalId: z.string().min(1).max(LIMITS.idChars),
    decision: z.enum([
      "applied",
      "rejected",
      "revision_requested",
      "apply_failed",
    ]),
    proposal: proposeStoryChangesSchema,
    results: z
      .array(storyChangeResultSchema)
      .min(1)
      .max(LIMITS.storyChanges)
      .optional(),
    feedback: z.string().min(1).max(LIMITS.summaryChars).optional(),
  })
  .strict();

export const planBeatSchema = z
  .object({ summary: z.string().trim().min(1).max(LIMITS.planBeatChars) })
  .strict();

/** A scene plan as the agent bound it: `chapter` as written, and its binding. */
export const scenePlanSchema = z
  .object({
    title: z.string().trim().min(1).max(LIMITS.planTitleChars),
    pointOfView: z
      .string()
      .trim()
      .min(1)
      .max(LIMITS.entityShortChars)
      .optional(),
    targetWords: z
      .number()
      .int()
      .min(LIMITS.planMinWords)
      .max(LIMITS.planMaxWords),
    beats: z.array(planBeatSchema).min(1).max(LIMITS.planBeats),
    notes: z.string().trim().min(1).max(LIMITS.planNotesChars).optional(),
    chapter: z.string().min(1).max(LIMITS.entityNameChars),
    boundChapter: boundReferenceSchema.extend({
      id: z.string().min(1).max(LIMITS.idChars),
    }),
  })
  .strict();

// `proposal` is the plan as proposed, for linkage; `plan` is what to draft.
export const planContinuationSchema = z
  .object({
    kind: z.literal("plan_approval"),
    previousRunId: z.string().min(1).max(LIMITS.idChars),
    approvalId: z.string().min(1).max(LIMITS.idChars),
    toolCallId: z.string().min(1).max(LIMITS.idChars),
    proposalId: z.string().min(1).max(LIMITS.idChars),
    decision: z.enum(["approved", "rejected", "revision_requested"]),
    proposal: scenePlanSchema,
    plan: scenePlanSchema.optional(),
    feedback: z.string().min(1).max(LIMITS.summaryChars).optional(),
  })
  .strict();

export const editorContextSchema = z
  .object({
    chapterId: z.string().min(1).max(LIMITS.idChars).nullable().optional(),
    persistedRevision: z.number().int().nonnegative().nullable().optional(),
    documentVersion: z.number().int().nonnegative().nullable().optional(),
    selection: selectionSchema.nullable().optional(),
    buffer: editorTextWindowSchema.nullable().optional(),
    dirty: z.boolean().default(false),
  })
  .strict();

export const userMessageSchema = z
  .object({
    role: z.literal("user"),
    parts: z
      .array(
        z
          .object({
            type: z.literal("text"),
            text: z.string().min(1).max(LIMITS.messageChars),
          })
          .strict(),
      )
      .min(1)
      .max(LIMITS.partsPerMessage),
  })
  .strict();

// KEEP IN SYNC with MODEL_ID_PATTERN in taleTribe-agents assistant/protocol.py.
export const MODEL_ID_PATTERN =
  /^(gemini|anthropic|openai)\/[A-Za-z0-9][A-Za-z0-9._:-]*$/;
export const modelIdSchema = z.string().max(120).regex(MODEL_ID_PATTERN);

// KEEP IN SYNC with story-data's assistantEditModes and the agents' RunRequest.
export const EDIT_MODES = ["ask", "auto", "read_only"] as const;
export type EditMode = (typeof EDIT_MODES)[number];

export const runRequestSchema = z
  .object({
    v: z.literal(ASSISTANT_PROTOCOL_VERSION),
    storyId: z.string().min(1).max(LIMITS.idChars),
    threadId: z.string().min(1).max(LIMITS.idChars).nullable().optional(),
    clientMessageId: z.string().min(1).max(LIMITS.idChars),
    message: userMessageSchema,
    editorContext: editorContextSchema.nullable().optional(),
    // Entity first: the editor schema defaults a missing `kind`.
    continuation: z
      .union([
        planContinuationSchema,
        entityContinuationSchema,
        editorContinuationSchema,
      ])
      .nullable()
      .optional(),
    // Writers' Room: several specialists on purpose, each shown as a card.
    // "plan" outlines a scene for approval before anything is written.
    mode: z
      .enum([
        "room",
        "plan",
        "compact",
        "create_character",
        "create_place",
        "create_plot",
        "edit_entry",
      ])
      .optional(),
    inlineTarget: z
      .object({
        kind: z.enum(["character", "place", "plot", "event"]),
        entityId: z.string().min(1).max(LIMITS.idChars),
        revision: z.number().int().nonnegative(),
        plotLineId: z.string().min(1).max(LIMITS.idChars).optional(),
      })
      .strict()
      .optional(),
    model: modelIdSchema.nullable().optional(),
    // Only "read_only" changes the run; "auto" is applied by the browser.
    editMode: z.enum(EDIT_MODES).optional(),
  })
  .strict();

export type Selection = z.infer<typeof selectionSchema>;
export type EditorContext = z.infer<typeof editorContextSchema>;
export type EditorTextWindow = z.infer<typeof editorTextWindowSchema>;
export type ReplaceOperation = z.infer<typeof replaceOperationSchema>;
export type ProposeEditorEditArgs = z.infer<typeof proposeEditorEditSchema>;
export type EditorApplyResult = z.infer<typeof editorApplyResultSchema>;
export type EditorContinuation = z.infer<typeof editorContinuationSchema>;
export type StoryChangeOperation = (typeof STORY_CHANGE_OPERATIONS)[number];
export type StoryChangeFields = z.infer<typeof storyChangeFieldsSchema>;
export type StoryChange = z.infer<typeof storyChangeSchema>;
export type ProposeStoryChangesArgs = z.infer<typeof proposeStoryChangesSchema>;
export type StoryChangeResult = z.infer<typeof storyChangeResultSchema>;
export type EntityContinuation = z.infer<typeof entityContinuationSchema>;
export type ScenePlan = z.infer<typeof scenePlanSchema>;
export type PlanContinuation = z.infer<typeof planContinuationSchema>;
export type AssistantContinuation =
  EditorContinuation | EntityContinuation | PlanContinuation;
export type InlineTarget = NonNullable<RunRequest["inlineTarget"]>;
export type RunMode = NonNullable<RunRequest["mode"]>;
export type UserMessage = RunContract.UserMessage;
export type RunRequest = GeneratedRunRequest;

/** Builds a well-formed run request, so callers cannot forget `v`. */
export function buildRunRequest(input: {
  storyId: string;
  text: string;
  clientMessageId: string;
  threadId?: string;
  editorContext?: EditorContext;
  continuation?: AssistantContinuation;
  mode?: RunMode;
  inlineTarget?: InlineTarget;
  model?: string;
  editMode?: EditMode;
}): RunRequest {
  return runRequestSchema.parse({
    v: ASSISTANT_PROTOCOL_VERSION,
    storyId: input.storyId,
    threadId: input.threadId,
    clientMessageId: input.clientMessageId,
    message: { role: "user", parts: [{ type: "text", text: input.text }] },
    editorContext: input.editorContext,
    continuation: input.continuation,
    mode: input.mode,
    inlineTarget: input.inlineTarget,
    model: input.model,
    editMode: input.editMode,
  }) as RunRequest;
}
