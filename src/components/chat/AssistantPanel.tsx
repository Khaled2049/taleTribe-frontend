import * as Dialog from "@radix-ui/react-dialog";
import {
  ActionBarPrimitive,
  AssistantRuntimeProvider,
  ComposerPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useAui,
  useAuiState,
  useLocalRuntime,
  type SourceMessagePartProps,
  type TextMessagePartProps,
  type ToolCallMessagePartProps,
} from "@assistant-ui/react";
import { auth } from "@novelsync/platform-auth";
import {
  ArrowDown,
  BookOpen,
  Check,
  CircleAlert,
  Copy,
  ExternalLink,
  FileSearch,
  Library,
  Gauge,
  ListChecks,
  Lock,
  ShieldCheck,
  ListTree,
  LoaderCircle,
  MapPin,
  MessageCircle,
  PanelRightClose,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Square,
  WandSparkles,
  WifiOff,
  Users,
  X,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { getFunctionUrl } from "@/cloudFunctions";
import {
  safeWebReferenceUrl,
  toolNavigationTarget,
} from "./assistantNavigation";
import { createAssistantAdapter } from "./assistantRuntime";
import type { AssistantMessageMetadata } from "./assistantRunModel";
import { HELP_COMMAND, ROOM_COMMAND, SLASH_COMMANDS } from "./slashCommands";
import { AssistantModelPicker } from "./AssistantModelPicker";
import {
  effectiveModel,
  matchModel,
  modelLabel,
  readLastModel,
  writeLastModel,
  type ModelChoices,
} from "./assistantModels";
import { useModelChoices } from "./useModelChoices";
import {
  StoryDataConflictError,
  storyMemoryRepo,
  storyWorkspaceRepo,
  storyWorldbuildingRepo,
  type AssistantCheckpoint,
  type CheckpointItem,
  type Story,
} from "@novelsync/story-data-client";
import { memoryQueryKey, rememberNote } from "@/lib/storyMemory";
import {
  pendingAssistantPrompt,
  subscribeAssistantPrompt,
  takeAssistantPrompt,
} from "./assistantPrompt";
import { SpecialistViewCard } from "./SpecialistViewCard";
import {
  EDIT_MODE_LABEL,
  EDIT_MODE_REPLY,
  autoApplyEligible,
  editModeFromName,
  nextEditMode,
} from "./editMode";
import { contextReading, contextTitle, windowOf } from "./contextMeter";
import { RewindControl, type RewindRequest } from "./RewindControl";
import {
  checkpointsFrom,
  rewindCheckpoints,
  rewindLeftChanges,
  rewindSummary,
} from "./checkpointRewind";
import { openAssistantWith } from "./assistantPrompt";
import {
  DraftPlanBeatPart,
  DraftScenePlanCard,
  ProposeScenePlanCard,
} from "./ScenePlanCards";
import { specialistView } from "./specialistView";
import { objectValue, proposalArgs } from "./toolParts";
import {
  proposeEditorEditSchema,
  type Capability,
  type EditMode,
  type ProposeEditorEditArgs,
} from "@novelsync/assistant-contracts";
import { AssistantMarkdown } from "@/components/chat/AssistantMarkdown";
import {
  useEditorBridge,
  useEditorBridgeChapterId,
  useProposalCheck,
  type CheckpointCapture,
  type ProposalCheck,
} from "@/components/editor/EditorBridge";
import {
  EditorActionLedger,
  type EditorActionState,
} from "./editorActionLedger";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { toast } from "sonner";
import {
  AssistantThreadSession,
  conversationKey,
  type ConversationTarget,
} from "./assistantHistory";
import {
  AssistantNewChatRow,
  AssistantThreadList,
} from "./AssistantThreadList";
import {
  ASSISTANT_DOCK_WIDTH_KEY,
  clampDockWidth,
  initialDockWidth,
  MAX_DOCK_WIDTH,
  MIN_DOCK_WIDTH,
} from "./assistantDock";
import { AssistantFab, AssistantRail } from "./AssistantDockParts";
import { tourAnchor } from "@/lib/tour/anchors";
import { AssistantTabs, type AssistantTab } from "./AssistantTabs";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import { useAssistantProposal } from "./AssistantProposalContext";
import {
  ApplyStoryChangesCard,
  ProposeStoryChangesCard,
} from "./StoryChangeCards";

const READ_TOOL_NAMES = [
  "get_story_overview",
  "list_story_entities",
  "get_story_entity",
  "search_story",
  "read_chapter",
  "read_current_editor",
] as const;
const EDITOR_ACTIONS_PRESENTED =
  import.meta.env.VITE_ASSISTANT_EDITOR_ACTIONS_ENABLED !== "false";
const SPECIALIST_COPY: Record<string, { name: string; working: string }> = {
  story_architect: {
    name: "Story Architect",
    working: "Getting a second opinion on structure and pacing",
  },
  character_editor: {
    name: "Character Editor",
    working: "Getting a second opinion on this character",
  },
  critic: { name: "Critic", working: "Getting an editorial read" },
  drafter: { name: "Drafting Agent", working: "Writing a draft for you" },
};
type ModelControl = {
  choices: ModelChoices;
  selectedId: string | null;
  stale: boolean;
  select: (id: string | null) => void;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
};

const AssistantPanelContext = createContext<{
  storyId: string;
  navigateTo: (to: string, state?: { assistantChapterId: string }) => void;
  actionLedger: EditorActionLedger;
  composerAutoFocus: boolean;
  model: ModelControl;
  plan: PlanControl;
  editMode: EditModeControl;
  checkpoints: AssistantCheckpoint[];
  /** Saves what an approved change wrote, against the message that proposed it. */
  recordCheckpoint: (
    messageKey: string,
    approvalId: string,
    items: CheckpointItem[],
  ) => void;
  rewind: (request: RewindRequest) => Promise<void>;
  /** Whether a message came from saved history rather than this session. */
  isRestored: (messageKey: string) => boolean;
} | null>(null);

type EditModeControl = { mode: EditMode; cycle: () => void };

type PlanControl = {
  on: boolean;
  toggle: () => void;
  /** The next send runs outside plan mode, whatever the toggle says. */
  skipOnce: () => void;
};

const noopSubscribe = () => () => undefined;
const zeroVersion = () => 0;

function resultItems(result: unknown): unknown[] {
  if (Array.isArray(result)) return result;
  const record = objectValue(result);
  if (Array.isArray(record?.entities)) return record.entities;
  if (Array.isArray(record?.results)) return record.results;
  return [];
}

/** What a finished consult reports, or null while it is still running. */
function consultDetail(
  result: Record<string, unknown> | null,
  drafting: boolean,
): string | null {
  if (result?.accepted === false) {
    return drafting
      ? "Could not draft this yet"
      : "Could not be consulted for this question";
  }
  if (result?.delivered === true) {
    return result.truncated === true
      ? "Draft written below — it was cut short"
      : "Draft written below";
  }
  if (result?.accepted !== true) return null;
  return result.reviewed === true
    ? "Weighed the other views — the answer below reflects it"
    : "Shared a view — the answer below weighs it";
}

function toolDetails(
  toolName: string,
  args: unknown,
  result: unknown,
): {
  title: string;
  detail: string;
  icon: ComponentType<{ className?: string }>;
} {
  const argRecord = objectValue(args);
  const resultRecord = objectValue(result);
  switch (toolName) {
    case "get_story_overview":
      return {
        title: "Looking over your story",
        detail:
          typeof resultRecord?.chapter_count === "number"
            ? `Read through ${resultRecord.chapter_count} ${resultRecord.chapter_count === 1 ? "chapter" : "chapters"}`
            : "Getting a sense of the whole thing",
        icon: Library,
      };
    case "list_story_entities": {
      const kind = String(argRecord?.kind ?? resultRecord?.kind ?? "detail");
      const plural =
        kind === "character"
          ? "characters"
          : kind === "place"
            ? "places"
            : kind === "plot"
              ? "plot lines"
              : "story details";
      const count = resultItems(result).length;
      return {
        title: `Checking your ${plural}`,
        detail: count ? `Found ${count}` : `Nothing written down yet`,
        icon:
          kind === "character" ? Users : kind === "place" ? MapPin : ListTree,
      };
    }
    case "get_story_entity":
      return {
        title:
          typeof resultRecord?.name === "string"
            ? `Looking up ${resultRecord.name}`
            : "Looking up a detail",
        detail: "Reading what you have written down",
        icon: FileSearch,
      };
    case "search_story": {
      const count = resultItems(result).length;
      return {
        title: "Searching your story",
        detail:
          typeof argRecord?.query === "string"
            ? `${count ? `Found ${count} ${count === 1 ? "mention" : "mentions"} of` : "Looking for"} “${argRecord.query}”`
            : "Looking through your pages",
        icon: Search,
      };
    }
    case "read_chapter":
      return {
        title:
          typeof resultRecord?.title === "string"
            ? `Reading “${resultRecord.title}”`
            : "Reading a chapter",
        icon: BookOpen,
        detail: "Going through the words on the page",
      };
    case "read_current_editor":
      return {
        title: "Looking at your highlight",
        detail:
          resultRecord?.available === false
            ? "Nothing was highlighted in the editor"
            : "Reading the words you picked out",
        icon: FileSearch,
      };
    case "consult_specialist": {
      const specialist = SPECIALIST_COPY[String(argRecord?.specialist)] ?? {
        name: "a specialist",
        working: "Getting a second opinion",
      };
      const drafting = argRecord?.specialist === "drafter";
      return {
        title: drafting
          ? `Handing this to the ${specialist.name}`
          : `Asking the ${specialist.name}`,
        detail: consultDetail(resultRecord, drafting) ?? specialist.working,
        icon: drafting ? WandSparkles : Users,
      };
    }
    default:
      return {
        title: "Reading your story",
        detail: "Looking something up — it cannot change your writing",
        icon: FileSearch,
      };
  }
}

function ReadToolCard({
  toolName,
  args,
  result,
  isError,
  status,
}: ToolCallMessagePartProps) {
  const context = useContext(AssistantPanelContext);
  const { title, detail, icon: Icon } = toolDetails(toolName, args, result);
  const resultRecord = objectValue(result);
  const items = resultItems(result);
  const stale = items.some((item) => objectValue(item)?.stale === true);
  const truncated =
    resultRecord?.truncated === true ||
    resultRecord?.chapters_truncated === true ||
    items.some((item) => objectValue(item)?.truncated === true);
  const running = status.type === "running";
  const target = context
    ? toolNavigationTarget(context.storyId, toolName, args, result)
    : null;

  return (
    <section
      className="my-2 overflow-hidden rounded-ns-lg border border-ns-border bg-ns-surface/80 font-ui shadow-ns-sm animate-ns-slide-down motion-reduce:animate-none"
      data-cy={`assistant-tool-${toolName}`}
      aria-label={`${title}: ${running ? "running" : isError ? "failed" : "complete"}`}
    >
      <div className="flex items-start gap-3 px-3 py-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ns-elevated text-ns-accent shadow-ns-sm">
          {running ? (
            <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
          ) : isError ? (
            <CircleAlert className="h-3.5 w-3.5 text-ns-destructive" />
          ) : (
            <Icon className="h-3.5 w-3.5" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-xs font-semibold text-ns-ink">
              {title}
            </p>
            {!running && !isError && (
              <Check className="h-3 w-3 text-ns-success" aria-hidden />
            )}
          </div>
          <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-ns-ink-secondary">
            {isError
              ? String(
                  resultRecord?.message ??
                    "This one did not work — try asking again.",
                )
              : detail}
          </p>
          {(stale || truncated) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {stale && (
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  May not include your latest edits
                </span>
              )}
              {truncated && (
                <span className="rounded-full border border-ns-border-strong bg-ns-elevated px-2 py-0.5 text-[10px] font-semibold text-ns-ink-secondary">
                  Showing part of it
                </span>
              )}
            </div>
          )}
        </div>
        {target && !running && !isError && (
          <button
            type="button"
            className="shrink-0 rounded-ns px-2 py-1 text-[10px] font-semibold text-ns-accent hover:bg-ns-accent-subtle"
            onClick={() => context?.navigateTo(target.to, target.state)}
          >
            {target.label}
          </button>
        )}
      </div>
    </section>
  );
}

const proposalProblem: Record<
  Exclude<ProposalCheck, { ok: true }>["reason"],
  string
> = {
  no_editor: "Open the matching chapter in the editor to review this change.",
  wrong_story: "This suggestion belongs to another story.",
  wrong_chapter:
    "The active chapter changed. Return to the original chapter to review it.",
  stale_revision:
    "The saved chapter changed after this suggestion was drafted.",
  stale_document: "The editor changed after this suggestion was drafted.",
  unsupported_operation:
    "This suggestion uses an edit shape the editor does not support.",
  invalid_range: "The suggested text range is no longer valid.",
  changed_text: "The selected words changed after this suggestion was drafted.",
  unsupported_selection:
    "This selection crosses a block or includes unsupported content.",
  unsupported_replacement:
    "This first edit release supports one plain-text paragraph at a time.",
};

function useEditorAction(
  ledger: EditorActionLedger | undefined,
  approvalId: string | undefined,
): EditorActionState {
  useSyncExternalStore(
    ledger?.subscribe ?? noopSubscribe,
    ledger?.getVersion ?? zeroVersion,
    ledger?.getVersion ?? zeroVersion,
  );
  return ledger && approvalId ? ledger.get(approvalId) : { status: "idle" };
}

function ProposeEditorEditCard({ status }: ToolCallMessagePartProps) {
  return (
    <div className="my-2 flex items-center gap-2 rounded-ns border border-ns-gold/30 bg-amber-500/5 px-3 py-2 font-ui text-[11px] text-ns-ink-secondary">
      {status.type === "running" ? (
        <LoaderCircle className="h-3.5 w-3.5 animate-spin text-ns-gold" />
      ) : (
        <WandSparkles className="h-3.5 w-3.5 text-ns-gold" />
      )}
      {status.type === "running"
        ? "Drafting a selection-only revision…"
        : "Revision drafted for review"}
    </div>
  );
}

function ApplyEditorEditCard({
  args,
  approval,
  respondToApproval,
}: ToolCallMessagePartProps) {
  const context = useContext(AssistantPanelContext);
  const proposalPreview = useAssistantProposal();
  const presentProposal = proposalPreview?.present;
  const clearProposal = proposalPreview?.clear;
  const bridge = useEditorBridge();
  const activeChapterId = useEditorBridgeChapterId();
  const { isOnline } = useNetworkStatus();
  const messageContent = useAuiState((state) => state.message.content);
  const messageKey = useAuiState((state) => state.message.id);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedback, setFeedback] = useState("");
  const approvalId = approval?.id;
  const action = useEditorAction(context?.actionLedger, approvalId);
  const proposalId = objectValue(args)?.proposalId;
  const proposal = useMemo<ProposeEditorEditArgs | null>(() => {
    const parsed = proposeEditorEditSchema.safeParse(
      proposalArgs(messageContent, "propose_editor_edit", proposalId),
    );
    return parsed.success ? parsed.data : null;
  }, [messageContent, proposalId]);
  const operation =
    proposal?.operations.length === 1 &&
    proposal.operations[0]?.type === "replace"
      ? proposal.operations[0]
      : null;
  const proposalCheck = useProposalCheck(proposal);
  const resolved =
    approval?.approved !== undefined || action.status === "resolved";
  const busy = action.status === "applying";
  const canApply =
    Boolean(approvalId && proposal && operation && proposalCheck.ok) &&
    !resolved &&
    !busy &&
    isOnline;
  const previewKey =
    approvalId ?? (typeof proposalId === "string" ? proposalId : undefined);

  const resolveDecision = useCallback(
    async (
      decision: "rejected" | "revision_requested",
      revisionFeedback?: string,
    ) => {
      if (!context || !approvalId || resolved || busy) return;
      context.actionLedger.resolve(approvalId, {
        decision,
        feedback: revisionFeedback,
      });
      try {
        await respondToApproval({
          approved: false,
          reason: decision,
        });
      } catch {
        context.actionLedger.reset(approvalId);
        toast.error("The decision could not be recorded. Please try again.");
      }
    },
    [approvalId, busy, context, respondToApproval, resolved],
  );

  const apply = useCallback(async () => {
    if (!context || !bridge || !approvalId || !proposal || !canApply) return;
    if (!context.actionLedger.beginApply(approvalId)) return;
    let captured: CheckpointCapture | null = null;
    const result = await bridge.applyProposal(proposal, (entry) => {
      captured = entry;
    });
    const entry = captured as CheckpointCapture | null;
    if (entry && result.status === "saved") {
      context.recordCheckpoint(messageKey, approvalId, [
        {
          kind: "chapter",
          op: "update",
          entityId: result.chapterId,
          label: entry.title || "Chapter",
          // The apply refuses unless the chapter is at the proposal's base.
          before: { html: entry.html, revision: proposal.baseRevision },
          afterRevision: entry.afterRevision,
        },
      ]);
    } else if (result.status === "saved") {
      toast(
        "Saved together with your own typing, so this edit can be undone in the editor but not rewound from the chat.",
      );
    }
    context.actionLedger.resolve(approvalId, {
      decision: result.status === "saved" ? "applied" : "apply_failed",
      result,
    });
    try {
      await respondToApproval({ approved: true, reason: "editor_action" });
    } catch {
      context.actionLedger.reset(approvalId);
      toast.error(
        result.status === "saved"
          ? "The edit was saved, but the assistant could not acknowledge it."
          : "The assistant could not record the save result.",
      );
    }
  }, [
    approvalId,
    bridge,
    canApply,
    context,
    messageKey,
    proposal,
    respondToApproval,
  ]);

  // Auto mode: a small edit in the open draft chapter saves itself. Only an
  // approval that arrived in this session qualifies: one restored from saved
  // history, even the newest, still waits for a click.
  const isLastMessage = useAuiState((state) => state.message.isLast);
  const autoTried = useRef(false);
  const [autoApplied, setAutoApplied] = useState(false);
  const autoEligible =
    context?.editMode.mode === "auto" &&
    isLastMessage &&
    !context.isRestored(messageKey) &&
    autoApplyEligible(proposal, {
      activeChapterId,
      released: bridge?.isActiveChapterReleased() ?? true,
      checkOk: proposalCheck.ok,
    });
  useEffect(() => {
    if (!autoEligible || !canApply || autoTried.current) return;
    autoTried.current = true;
    setAutoApplied(true);
    void apply();
  }, [apply, autoEligible, canApply]);

  const reject = useCallback(() => {
    void resolveDecision("rejected");
  }, [resolveDecision]);

  const askForRevision = useCallback(() => {
    setShowFeedback(true);
  }, []);

  useEffect(() => {
    if (!presentProposal || !clearProposal || !previewKey) return;
    if (proposal && !resolved && proposalCheck.ok) {
      presentProposal({
        key: previewKey,
        proposal,
        canApply,
        busy,
        apply: () => void apply(),
        reject,
        askForRevision,
      });
      return () => clearProposal(previewKey);
    }
    clearProposal(previewKey);
  }, [
    apply,
    askForRevision,
    busy,
    canApply,
    clearProposal,
    previewKey,
    presentProposal,
    proposal,
    proposalCheck.ok,
    reject,
    resolved,
  ]);

  const copyReplacement = async () => {
    if (!operation) return;
    try {
      await navigator.clipboard.writeText(operation.replacementText);
      toast.success("Replacement copied.");
    } catch {
      toast.error("Couldn't copy the replacement.");
    }
  };

  const submitRevision = async () => {
    const bounded = feedback.trim().slice(0, 500);
    if (!bounded) return;
    await resolveDecision("revision_requested", bounded);
  };

  const terminalMessage =
    action.status !== "resolved"
      ? null
      : action.decision === "applied"
        ? "Applied and saved. Undo remains available in the editor."
        : action.decision === "apply_failed"
          ? action.result?.status === "applied_local_save_conflict"
            ? "Applied locally, but the saved chapter changed elsewhere. Your local edit was kept."
            : action.result?.status === "stale" ||
                action.result?.status === "invalid"
              ? "The suggestion became stale before it could be applied."
              : "Applied locally, but it could not be saved. Your local edit was kept."
          : action.decision === "revision_requested"
            ? "Revision notes sent."
            : "Suggestion rejected. No text changed.";

  if (
    autoApplied &&
    operation &&
    (busy || (action.status === "resolved" && action.decision === "applied"))
  ) {
    return (
      <div
        className="my-3 flex items-start gap-2 rounded-ns border border-ns-border bg-ns-surface px-3 py-2"
        data-cy="assistant-edit-auto"
        role="status"
      >
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ns-accent" />
        <p className="min-w-0 flex-1 font-ui text-xs leading-5 text-ns-ink-secondary">
          <span className="font-semibold text-ns-ink">
            {busy ? "Saving automatically…" : "Saved automatically"}
          </span>{" "}
          · <span className="line-through">{operation.originalText}</span> →{" "}
          <span className="text-ns-ink">
            {operation.replacementText || "(deleted)"}
          </span>
        </p>
        {!busy && context && (
          <RewindControl
            checkpoints={context.checkpoints}
            rewind={context.rewind}
          />
        )}
      </div>
    );
  }

  return (
    <section
      className="my-3 overflow-hidden rounded-[0.9rem] border border-ns-gold/35 bg-ns-elevated shadow-ns"
      data-cy="assistant-edit-review"
      aria-label="Review editor suggestion"
    >
      <header className="border-b border-ns-gold/25 bg-[linear-gradient(120deg,var(--ns-accent-subtle),transparent_70%)] px-4 py-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-ns-gold/30 bg-ns-bg text-ns-gold shadow-ns-sm">
            <WandSparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-ui text-[10px] font-semibold uppercase tracking-[0.14em] text-ns-gold">
              Manuscript suggestion
            </p>
            <h4 className="mt-0.5 font-heading text-base font-semibold leading-5 text-ns-ink">
              {proposal?.summary ?? "Review unavailable"}
            </h4>
            <p className="mt-1 truncate font-ui text-[10px] text-ns-ink-muted">
              {bridge?.getActiveChapterTitle() ?? "Current chapter"} · one
              selection
            </p>
          </div>
        </div>
      </header>

      {operation ? (
        <div className="grid border-b border-ns-border sm:grid-cols-2">
          <div className="border-b border-ns-border bg-red-500/[0.035] p-3 sm:border-b-0 sm:border-r">
            <p className="font-ui text-[9px] font-bold uppercase tracking-[0.16em] text-red-700 dark:text-red-300">
              Before · {operation.originalText.length} chars
            </p>
            <p className="mt-2 whitespace-pre-wrap font-heading text-sm leading-6 text-ns-ink-secondary line-through decoration-red-500/60">
              {operation.originalText}
            </p>
          </div>
          <div className="bg-emerald-500/[0.035] p-3">
            <p className="font-ui text-[9px] font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300">
              After · {operation.replacementText.length} chars
            </p>
            <p className="mt-2 whitespace-pre-wrap font-heading text-sm leading-6 text-ns-ink">
              {operation.replacementText || (
                <span className="italic text-ns-ink-muted">
                  Delete selection
                </span>
              )}
            </p>
          </div>
        </div>
      ) : (
        <p className="border-b border-ns-border px-4 py-3 font-ui text-xs text-ns-destructive">
          The proposal payload could not be matched safely.
        </p>
      )}

      <div className="space-y-3 px-4 py-3">
        {!proposalCheck.ok && !terminalMessage && (
          <p
            role="status"
            className="font-ui text-xs leading-5 text-amber-700 dark:text-amber-300"
          >
            {proposalProblem[proposalCheck.reason]}
          </p>
        )}
        {!isOnline && !terminalMessage && (
          <p className="flex items-center gap-1.5 font-ui text-xs text-amber-700 dark:text-amber-300">
            <WifiOff className="h-3.5 w-3.5" /> Reconnect before applying so the
            edit can be saved.
          </p>
        )}
        {terminalMessage && (
          <p
            role="status"
            className="rounded-ns bg-ns-surface px-3 py-2 font-ui text-xs leading-5 text-ns-ink-secondary"
          >
            {terminalMessage}
          </p>
        )}

        {showFeedback && !resolved && (
          <div className="space-y-2">
            <label className="block font-ui text-[10px] font-semibold uppercase tracking-wide text-ns-ink-secondary">
              Revision note
              <textarea
                value={feedback}
                maxLength={500}
                autoFocus
                onChange={(event) => setFeedback(event.target.value)}
                placeholder="What should change in the next version?"
                className="mt-1.5 min-h-20 w-full resize-y rounded-ns border border-ns-border-strong bg-ns-bg p-2.5 text-xs font-normal normal-case tracking-normal text-ns-ink outline-none focus:border-ns-accent focus:ring-2 focus:ring-[var(--ns-ring)]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowFeedback(false)}
                className="rounded-ns px-2.5 py-1.5 font-ui text-xs text-ns-ink-secondary hover:bg-ns-surface-hover"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!feedback.trim()}
                onClick={() => void submitRevision()}
                className="rounded-ns bg-ns-ink px-2.5 py-1.5 font-ui text-xs font-semibold text-ns-bg disabled:opacity-40"
              >
                Send note
              </button>
            </div>
          </div>
        )}

        {!showFeedback && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-cy="assistant-edit-apply"
              disabled={!canApply}
              onClick={() => void apply()}
              className="inline-flex items-center gap-1.5 rounded-ns bg-ns-accent px-3 py-2 font-ui text-xs font-semibold text-white shadow-ns-sm hover:bg-ns-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              {busy ? "Applying…" : "Apply & save"}
            </button>
            <button
              type="button"
              disabled={resolved || busy}
              onClick={() => void resolveDecision("rejected")}
              className="rounded-ns border border-ns-border-strong px-3 py-2 font-ui text-xs font-semibold text-ns-ink-secondary hover:bg-ns-surface-hover disabled:opacity-40"
            >
              Reject
            </button>
            <button
              type="button"
              disabled={resolved || busy}
              onClick={() => setShowFeedback(true)}
              className="rounded-ns px-2 py-2 font-ui text-xs text-ns-accent hover:bg-ns-accent-subtle disabled:opacity-40"
            >
              Ask for revision
            </button>
            <button
              type="button"
              disabled={!operation}
              onClick={() => void copyReplacement()}
              className="ml-auto inline-flex items-center gap-1 rounded-ns px-2 py-2 font-ui text-xs text-ns-ink-muted hover:bg-ns-surface-hover"
              aria-label="Copy replacement text"
            >
              <Copy className="h-3.5 w-3.5" /> Copy
            </button>
          </div>
        )}
        <span className="sr-only" aria-live="polite">
          {activeChapterId ? terminalMessage : null}
        </span>
      </div>
    </section>
  );
}

/** In room mode a specialist's view is its own card; otherwise a status line. */
function ConsultSpecialistPart(props: ToolCallMessagePartProps) {
  const view = specialistView(props.result);
  return view ? (
    <SpecialistViewCard view={view} />
  ) : (
    <ReadToolCard {...props} />
  );
}

function ApplyStoryChangesPart(props: ToolCallMessagePartProps) {
  const context = useContext(AssistantPanelContext);
  return (
    <ApplyStoryChangesCard
      {...props}
      storyId={context?.storyId}
      ledger={context?.actionLedger}
      recordCheckpoint={context?.recordCheckpoint}
    />
  );
}

function DraftScenePlanPart(props: ToolCallMessagePartProps) {
  const context = useContext(AssistantPanelContext);
  const aui = useAui();
  const plan = context?.plan;
  const sendOutsidePlan = useCallback(
    (text: string) => {
      plan?.skipOnce();
      aui.composer().setText(text);
      aui.composer().send();
    },
    [aui, plan],
  );
  return (
    <DraftScenePlanCard
      {...props}
      ledger={context?.actionLedger}
      sendOutsidePlan={plan ? sendOutsidePlan : undefined}
    />
  );
}

function PlainTextPart({ text }: TextMessagePartProps) {
  const role = useAuiState((state) => state.message.role);
  if (role === "user") {
    return (
      <p className="whitespace-pre-wrap font-ui text-sm leading-6 text-ns-bg">
        {text}
      </p>
    );
  }
  return <AssistantMarkdown text={text} />;
}

function StorySource({ title, providerMetadata }: SourceMessagePartProps) {
  const meta = objectValue(providerMetadata?.novelsync);
  const url = safeWebReferenceUrl(meta?.kind, meta?.url);
  const snippet = typeof meta?.snippet === "string" ? meta.snippet : null;
  const chip = (
    <span
      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-ns-border bg-ns-elevated px-2.5 py-1 font-ui text-[10px] font-semibold text-ns-ink-secondary shadow-ns-sm"
      title={snippet ?? title}
    >
      <BookOpen className="h-3 w-3 shrink-0 text-ns-accent" aria-hidden />
      <span className="truncate">{title}</span>
      {url && <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />}
    </span>
  );
  return url ? (
    <a href={url} target="_blank" rel="noreferrer" className="no-underline">
      {chip}
    </a>
  ) : (
    chip
  );
}

function MessageMetadata() {
  const metadata = useAuiState((state) =>
    state.message.role === "assistant"
      ? (state.message.metadata.custom?.novelsync as
          AssistantMessageMetadata | undefined)
      : undefined,
  );
  const messageStatus = useAuiState((state) => state.message.status);
  const context = useContext(AssistantPanelContext);
  if (!metadata) return null;
  const usage = metadata.usage;
  const answeredBy = modelLabel(
    metadata.model,
    context?.model.choices.models ?? [],
  );
  const tokens = usage.promptTokens + usage.completionTokens;
  const cancelled =
    messageStatus?.type === "incomplete"
      ? messageStatus.reason === "cancelled"
      : false;
  const notice = cancelled
    ? "Stopped. The partial response above was kept."
    : metadata.notice;
  const noticeReason = cancelled ? "run.cancelled" : metadata.finishReason;

  return (
    <div
      className="mt-3 space-y-2 font-ui"
      data-cy="assistant-metadata"
      data-run-id={metadata.runId ?? undefined}
    >
      {metadata.failure && (
        <div
          role="alert"
          className="rounded-ns border border-ns-destructive/25 bg-ns-accent-subtle px-3 py-2 text-xs leading-5 text-ns-ink-secondary"
          data-cy={`assistant-error-${metadata.failure.code}`}
        >
          <span className="font-semibold text-ns-ink">
            Couldn’t finish this response.{" "}
          </span>
          {metadata.failure.message}
        </div>
      )}
      {notice && (
        <div
          className="rounded-ns border border-ns-gold/25 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-ns-ink-secondary"
          data-cy={`assistant-notice-${noticeReason}`}
        >
          {notice}
        </div>
      )}
      {usage.modelCalls > 0 && (
        <p
          className="text-[10px] tracking-wide text-ns-ink-muted"
          data-cy="assistant-usage"
        >
          This response{answeredBy ? ` · ${answeredBy}` : ""} ·{" "}
          {tokens.toLocaleString()} tokens · {usage.credits.toLocaleString()}{" "}
          credits
          {usage.modelCalls > 1 ? ` · ${usage.modelCalls} model calls` : ""}
        </p>
      )}
    </div>
  );
}

function AssistantConnectionError() {
  const hasStructuredFailure = useAuiState(
    (state) =>
      state.message.role === "assistant" &&
      Boolean(
        (
          state.message.metadata.custom?.novelsync as
            AssistantMessageMetadata | undefined
        )?.failure,
      ),
  );
  if (hasStructuredFailure) return null;

  return (
    <div role="alert" className="mt-2 text-xs text-ns-destructive">
      Could not reach the assistant. Nothing was changed — please try again.
    </div>
  );
}

function AssistantWorkingState() {
  return (
    <div
      role="status"
      aria-live="polite"
      data-cy="assistant-working"
      className="relative mt-2 overflow-hidden rounded-ns-lg border border-ns-gold/25 bg-ns-surface/80 px-4 py-3 shadow-ns-sm"
    >
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-px animate-pulse bg-gradient-to-r from-transparent via-ns-gold/70 to-transparent motion-reduce:animate-none"
      />
      <div className="flex items-center gap-3">
        <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ns-gold/30 bg-ns-elevated text-ns-gold shadow-ns-sm">
          <span className="absolute inset-1 animate-ping rounded-full border border-ns-gold/20 motion-reduce:animate-none" />
          <Sparkles className="relative h-4 w-4 animate-pulse motion-reduce:animate-none" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-sm font-semibold text-ns-ink">
            Gathering the threads
          </p>
          <p className="mt-0.5 font-ui text-[11px] leading-4 text-ns-ink-secondary">
            Reading your story and shaping a careful response…
          </p>
        </div>
        <span className="flex shrink-0 items-end gap-1" aria-hidden>
          <span className="h-1.5 w-1.5 animate-[pulse_1.2s_ease-in-out_infinite] rounded-full bg-ns-gold motion-reduce:animate-none" />
          <span className="h-2.5 w-1.5 animate-[pulse_1.2s_ease-in-out_0.2s_infinite] rounded-full bg-ns-accent/70 motion-reduce:animate-none" />
          <span className="h-4 w-1.5 animate-[pulse_1.2s_ease-in-out_0.4s_infinite] rounded-full bg-ns-gold motion-reduce:animate-none" />
        </span>
      </div>
    </div>
  );
}

/**
 * The answer to `/help`, rendered from the catalog the agents repository
 * generates. It reuses the icon each tool already carries in `toolDetails` so
 * a capability here and the same tool in a transcript read as one thing.
 */
const CAPABILITY_ICONS: Record<
  string,
  ComponentType<{ className?: string }>
> = {
  story_overview: Library,
  list_entities: Users,
  entity_detail: FileSearch,
  search_story: Search,
  read_chapter: BookOpen,
  read_current_editor: ListTree,
  propose_edit: WandSparkles,
  research_web: ExternalLink,
};

function CapabilityRow({ capability }: { capability: Capability }) {
  const Icon = CAPABILITY_ICONS[capability.id] ?? MessageCircle;
  return (
    <li className="rounded-ns-lg border border-ns-border bg-ns-elevated p-3 shadow-ns-sm">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-ns-border bg-ns-surface text-ns-accent">
          <Icon className="h-3.5 w-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-sm font-semibold text-ns-ink">
            {capability.title}
          </p>
          <p className="mt-0.5 text-[13px] leading-5 text-ns-ink-secondary">
            {capability.summary}
          </p>
          {capability.limits && (
            <p className="mt-1 font-ui text-[11px] leading-4 text-ns-ink-muted">
              {capability.limits}
            </p>
          )}
          <ThreadPrimitive.Suggestion
            prompt={capability.example}
            send
            className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border border-ns-border bg-ns-surface px-2.5 py-1 text-left font-ui text-[11px] leading-4 text-ns-ink-secondary transition-colors hover:border-ns-border-strong hover:text-ns-ink"
          >
            <Sparkles className="h-3 w-3 shrink-0 text-ns-accent" aria-hidden />
            <span className="truncate">{capability.example}</span>
          </ThreadPrimitive.Suggestion>
        </div>
      </div>
    </li>
  );
}

function HelpCard({
  help,
}: {
  help: NonNullable<AssistantMessageMetadata["help"]>;
}) {
  return (
    <section data-cy="assistant-help" className="mt-1">
      <p className="text-[15px] leading-7 text-ns-ink">{help.preamble}</p>
      <ul className="mt-3 grid gap-2">
        {help.capabilities.map((capability) => (
          <CapabilityRow key={capability.id} capability={capability} />
        ))}
      </ul>
      <ul
        data-cy="assistant-help-commands"
        className="mt-3 space-y-1 border-t border-ns-border pt-2.5 font-ui text-[11px] leading-4 text-ns-ink-secondary"
      >
        {SLASH_COMMANDS.map((command) => (
          <li key={command.usage}>
            <code className="font-semibold text-ns-ink">{command.usage}</code> —{" "}
            {command.summary}
          </li>
        ))}
      </ul>
      <ul className="mt-3 space-y-1 border-t border-ns-border pt-2.5 font-ui text-[11px] leading-4 text-ns-ink-muted">
        {help.boundaries.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

function AssistantMessage() {
  const role = useAuiState((state) => state.message.role);
  const waitingForFirstPart = useAuiState(
    (state) =>
      state.message.status?.type === "running" &&
      state.message.content.length === 0,
  );
  const help = useAuiState((state) =>
    state.message.role === "assistant"
      ? ((
          state.message.metadata.custom?.novelsync as
            AssistantMessageMetadata | undefined
        )?.help ?? null)
      : null,
  );
  const isAssistant = role === "assistant";
  const panel = useContext(AssistantPanelContext);
  return (
    <MessagePrimitive.Root
      className={`group mx-auto w-full max-w-2xl px-4 py-3 ${isAssistant ? "" : "flex justify-end"}`}
      data-cy={isAssistant ? "assistant-message" : "assistant-user-message"}
    >
      <div
        className={
          isAssistant
            ? "max-w-full"
            : "max-w-[85%] rounded-[1.15rem_1.15rem_0.3rem_1.15rem] bg-ns-ink px-4 py-2.5 font-ui text-sm leading-6 text-ns-bg shadow-ns-sm"
        }
      >
        {isAssistant && (
          <div className="mb-2 flex items-center gap-2 font-ui text-[10px] font-semibold uppercase tracking-[0.13em] text-ns-ink-muted">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ns-accent text-white">
              <Sparkles className="h-3 w-3" aria-hidden />
            </span>
            Story assistant
          </div>
        )}
        {isAssistant && waitingForFirstPart && <AssistantWorkingState />}
        {/* The text part stays in the message so copy and assistive tech still
            reach it; only the rendering is replaced. */}
        {help ? (
          <HelpCard help={help} />
        ) : (
          <MessagePrimitive.Parts
            components={{
              Text: PlainTextPart,
              Source: StorySource,
              tools: {
                by_name: {
                  ...Object.fromEntries(
                    READ_TOOL_NAMES.map((name) => [name, ReadToolCard]),
                  ),
                  propose_editor_edit: ProposeEditorEditCard,
                  apply_editor_edit: ApplyEditorEditCard,
                  propose_story_changes: ProposeStoryChangesCard,
                  apply_story_changes: ApplyStoryChangesPart,
                  propose_scene_plan: ProposeScenePlanCard,
                  draft_scene_plan: DraftScenePlanPart,
                  draft_plan_beat: DraftPlanBeatPart,
                  consult_specialist: ConsultSpecialistPart,
                },
                Fallback: ReadToolCard,
              },
            }}
          />
        )}
        {isAssistant && <MessageMetadata />}
        <MessagePrimitive.Error>
          <AssistantConnectionError />
        </MessagePrimitive.Error>
        {isAssistant && (
          <ActionBarPrimitive.Root
            hideWhenRunning
            className="mt-2 flex items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100"
          >
            <ActionBarPrimitive.Copy
              aria-label="Copy response"
              title="Copy response"
              className="rounded-ns p-1.5 text-ns-ink-muted hover:bg-ns-surface-hover hover:text-ns-ink"
            >
              <Copy className="h-3.5 w-3.5" />
            </ActionBarPrimitive.Copy>
            <ActionBarPrimitive.Reload
              aria-label="Retry response"
              title="Retry response"
              data-cy="assistant-retry"
              className="rounded-ns p-1.5 text-ns-ink-muted hover:bg-ns-surface-hover hover:text-ns-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </ActionBarPrimitive.Reload>
            {panel && (
              <RewindControl
                checkpoints={panel.checkpoints}
                rewind={panel.rewind}
              />
            )}
          </ActionBarPrimitive.Root>
        )}
      </div>
    </MessagePrimitive.Root>
  );
}

function EmptyAssistant() {
  const suggestions: readonly (readonly [string, string])[] = [
    // First, because everything below is an example of one thing this answers.
    ["What can you help with?", HELP_COMMAND],
    [
      "See the big picture",
      "Give me an overview of this story and its chapters.",
    ],
    ["Meet your characters", "List the characters in this story."],
    [
      "Search your story",
      "Search the story for the protagonist’s central conflict.",
    ],
    [
      "Convene the writers' room",
      `${ROOM_COMMAND} What is the weakest part of this story, and why?`,
    ],
    ...(EDITOR_ACTIONS_PRESENTED
      ? [
          [
            "Improve what you highlighted",
            "Suggest a tighter revision for the text I selected in the editor.",
          ] as const,
        ]
      : []),
  ] as const;
  return (
    <ThreadPrimitive.Empty>
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center px-6 py-12 text-center">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-ns-border bg-ns-elevated text-ns-accent shadow-ns">
          <Sparkles className="h-6 w-6" />
        </div>
        <h3 className="font-heading text-2xl font-medium text-ns-ink">
          Read between the lines
        </h3>
        <p className="mt-2 text-sm leading-6 text-ns-ink-secondary">
          Ask anything about your chapters, characters, places or plot.
          {EDITOR_ACTIONS_PRESENTED
            ? " If you highlight a passage, it can suggest a rewrite — nothing changes until you say yes."
            : " It only reads your story. Your writing stays exactly as you left it."}
        </p>
        <div className="mt-7 grid gap-2 text-left">
          {suggestions.map(([label, prompt], index) => (
            <ThreadPrimitive.Suggestion
              key={label}
              prompt={prompt}
              send
              style={{ animationDelay: `${120 + index * 60}ms` }}
              className="group rounded-ns-lg border border-ns-border bg-ns-elevated px-3.5 py-3 text-left opacity-0 shadow-ns-sm transition-all duration-200 ease-ns-spring animate-ns-slide-up hover:-translate-y-0.5 hover:border-ns-accent hover:shadow-ns motion-reduce:transform-none motion-reduce:animate-none motion-reduce:opacity-100 motion-reduce:transition-none"
            >
              <span className="block font-ui text-[10px] font-semibold uppercase tracking-[0.12em] text-ns-accent">
                {label}
              </span>
              <span className="mt-1 block text-sm leading-5 text-ns-ink-secondary">
                {prompt}
              </span>
            </ThreadPrimitive.Suggestion>
          ))}
        </div>
      </div>
    </ThreadPrimitive.Empty>
  );
}

const usePendingPrompt = () =>
  useSyncExternalStore(subscribeAssistantPrompt, pendingAssistantPrompt);

/** Fills the composer with a prompt another view prepared, once nothing is running. */
function usePreparedPrompt(storyId: string | undefined) {
  const aui = useAui();
  const pending = usePendingPrompt();
  const running = useAuiState((state) => state.thread.isRunning);
  useEffect(() => {
    if (!storyId || running || pending?.storyId !== storyId) return;
    const request = takeAssistantPrompt(storyId);
    if (!request) return;
    aui.composer().setText(request.prompt);
    if (request.autoSend) aui.composer().send();
  }, [aui, pending, running, storyId]);
}

function ModelStaleNotice({ model }: { model: ModelControl }) {
  if (!model.stale) return null;
  return (
    <p
      role="status"
      data-cy="assistant-model-stale"
      className="mb-2 rounded-ns border border-ns-gold/25 bg-amber-500/10 px-3 py-1.5 font-ui text-[11px] leading-4 text-ns-ink-secondary"
    >
      The model saved on this conversation isn’t available any more, so the
      default model will answer. Choose another below.
    </p>
  );
}

function ContextMeter({ model }: { model: ModelControl }) {
  // The newest assistant reply's last model call is the best measure of what
  // the next run will send.
  const lastPromptTokens = useAuiState((state) => {
    for (let i = state.thread.messages.length - 1; i >= 0; i -= 1) {
      const message = state.thread.messages[i];
      if (message.role !== "assistant") continue;
      const metadata = message.metadata.custom?.novelsync as
        AssistantMessageMetadata | undefined;
      const tokens = metadata?.usage?.lastPromptTokens;
      if (tokens) return tokens;
    }
    return null;
  });
  const reading = contextReading(
    lastPromptTokens,
    windowOf(model.choices.models, model.selectedId ?? model.choices.defaultId),
  );
  if (!reading) return null;
  return (
    <span
      data-cy="assistant-context-meter"
      title={contextTitle(reading)}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-1 font-ui text-[11px] tabular-nums ${
        reading.high
          ? "text-amber-700 dark:text-amber-300"
          : "text-ns-ink-muted"
      }`}
    >
      <Gauge className="h-3 w-3" />
      {reading.percent}%
    </span>
  );
}

function Composer() {
  const context = useContext(AssistantPanelContext);
  usePreparedPrompt(context?.storyId);
  const running = useAuiState((state) => state.thread.isRunning);
  const model = context?.model;
  const plan = context?.plan;
  const editMode = context?.editMode;
  return (
    <>
      {model && <ModelStaleNotice model={model} />}
      <ComposerPrimitive.Root className="rounded-ns-xl border border-ns-border-strong bg-ns-bg p-2 shadow-ns-sm focus-within:border-ns-accent focus-within:ring-2 focus-within:ring-[var(--ns-ring)]">
        <ComposerPrimitive.Input
          autoFocus={context?.composerAutoFocus ?? true}
          aria-label="Ask about this story"
          data-cy="assistant-input"
          placeholder="Ask about this story…"
          rows={1}
          maxRows={5}
          className="block max-h-32 min-h-11 w-full resize-none bg-transparent px-2 py-2 font-ui text-sm leading-6 text-ns-ink outline-none placeholder:text-ns-ink-muted"
        />
        <div className="flex items-center justify-end gap-3 px-1 pb-0.5">
          <div className="mr-auto flex min-w-0 items-center gap-1.5">
            {plan && (
              <button
                type="button"
                aria-pressed={plan.on}
                data-cy="assistant-plan-toggle"
                disabled={running}
                onClick={plan.toggle}
                title={
                  plan.on
                    ? "Plan mode: the assistant outlines a scene for your approval before writing it."
                    : "Turn on plan mode to approve an outline before a scene is written."
                }
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 font-ui text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                  plan.on
                    ? "border-ns-accent bg-ns-accent-subtle text-ns-accent"
                    : "border-ns-border text-ns-ink-secondary hover:bg-ns-surface-hover"
                }`}
              >
                <ListChecks className="h-3 w-3" />
                Plan
              </button>
            )}
            {editMode && (
              <button
                type="button"
                data-cy="assistant-edit-mode"
                disabled={running}
                onClick={editMode.cycle}
                title={`${EDIT_MODE_REPLY[editMode.mode]} Click to change.`}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 font-ui text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                  editMode.mode === "ask"
                    ? "border-ns-border text-ns-ink-secondary hover:bg-ns-surface-hover"
                    : "border-ns-accent bg-ns-accent-subtle text-ns-accent"
                }`}
              >
                {editMode.mode === "read_only" ? (
                  <Lock className="h-3 w-3" />
                ) : (
                  <ShieldCheck className="h-3 w-3" />
                )}
                {EDIT_MODE_LABEL[editMode.mode]}
              </button>
            )}
            {model && <ContextMeter model={model} />}
            {model && (
              <AssistantModelPicker
                choices={model.choices}
                selectedId={model.selectedId}
                onSelect={model.select}
                open={model.pickerOpen}
                onOpenChange={model.setPickerOpen}
                disabled={running}
              />
            )}
          </div>
          <ThreadPrimitive.If running={false}>
            <ComposerPrimitive.Send
              aria-label="Send message"
              data-cy="assistant-send"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-ns-accent text-white shadow-ns-sm transition-transform hover:bg-ns-accent-hover active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
            >
              <Send className="h-3.5 w-3.5" />
            </ComposerPrimitive.Send>
          </ThreadPrimitive.If>
          <ThreadPrimitive.If running>
            <ComposerPrimitive.Cancel
              aria-label="Stop response"
              data-cy="assistant-stop"
              className="flex h-8 items-center gap-1.5 rounded-full bg-ns-ink px-3 font-ui text-[11px] font-semibold text-ns-bg"
            >
              <Square className="h-3 w-3 fill-current" />
              Stop
            </ComposerPrimitive.Cancel>
          </ThreadPrimitive.If>
        </div>
      </ComposerPrimitive.Root>
    </>
  );
}

/** Open state is owned by FloatingChatButton, which mounts this on first use. */
export default function AssistantPanel({
  storyId,
  desktopOpen,
  setDesktopOpen,
  mobileOpen,
  setMobileOpen,
  restored = false,
}: {
  storyId: string;
  desktopOpen: boolean;
  setDesktopOpen: (open: boolean) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  restored?: boolean;
}) {
  const [target, setTarget] = useState<ConversationTarget>({ mode: "latest" });
  const [composerAutoFocus, setComposerAutoFocus] = useState(!restored);
  // The keyboard shortcut opens the dock from outside this component.
  useEffect(() => {
    if (!restored) setComposerAutoFocus(true);
  }, [restored]);
  const openDesktop = useCallback(
    (open: boolean) => {
      setComposerAutoFocus(true);
      setDesktopOpen(open);
    },
    [setDesktopOpen],
  );
  const openMobile = useCallback(
    (open: boolean) => {
      setComposerAutoFocus(true);
      setMobileOpen(open);
    },
    [setMobileOpen],
  );
  const select = useCallback((next: ConversationTarget) => {
    setComposerAutoFocus(true);
    setTarget(next);
  }, []);

  return (
    <AssistantConversation
      key={conversationKey(target)}
      storyId={storyId}
      desktopOpen={desktopOpen}
      setDesktopOpen={openDesktop}
      mobileOpen={mobileOpen}
      setMobileOpen={openMobile}
      target={target}
      onSelect={select}
      composerAutoFocus={composerAutoFocus}
    />
  );
}

function AssistantFooter({
  tab,
  activeTitle,
  target,
  onSelect,
}: {
  tab: AssistantTab;
  activeTitle: string | null;
  target: ConversationTarget;
  onSelect: (target: ConversationTarget) => void;
}) {
  const running = useAuiState((state) => state.thread.isRunning);
  return (
    <div className="shrink-0 border-t border-ns-border bg-ns-elevated/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur">
      <AssistantNewChatRow
        activeTitle={activeTitle}
        target={target}
        disabled={running}
        onSelect={onSelect}
      />
      {tab === "chat" ? <Composer /> : null}
    </div>
  );
}

function AssistantConversation({
  storyId,
  desktopOpen,
  setDesktopOpen,
  mobileOpen,
  setMobileOpen,
  target,
  onSelect,
  composerAutoFocus,
}: {
  storyId: string;
  desktopOpen: boolean;
  setDesktopOpen: (open: boolean) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  target: ConversationTarget;
  onSelect: (target: ConversationTarget) => void;
  composerAutoFocus: boolean;
}) {
  const activeRequest = useRef<AbortController | null>(null);
  const editorBridge = useEditorBridge();
  const [actionLedger] = useState(() => new EditorActionLedger());
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isLgUp } = useBreakpoint();
  const [dockWidth, setDockWidth] = useState(initialDockWidth);
  const [activeTitle, setActiveTitle] = useState<string | null>(null);
  const threadSession = useMemo(
    () => new AssistantThreadSession(storyId, undefined, target),
    [storyId, target],
  );
  // Messages loaded from saved history, so a pending approval in one of them
  // never auto-applies when the conversation is reopened.
  const restoredRef = useRef(new Set<string>());
  const history = useMemo(() => {
    const adapter = threadSession.history();
    return {
      ...adapter,
      load: async () => {
        const repository = await adapter.load();
        for (const item of repository.messages)
          restoredRef.current.add(item.message.id);
        return repository;
      },
    };
  }, [threadSession]);
  const isRestored = useCallback(
    (messageKey: string) => restoredRef.current.has(messageKey),
    [],
  );
  const choices = useModelChoices();
  // undefined until the thread loads; null is the default model.
  const [storedModel, setStoredModel] = useState<string | null | undefined>(
    undefined,
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const effective = effectiveModel(storedModel, choices);
  const modelRef = useRef<string | undefined>(undefined);
  modelRef.current = effective.id ?? undefined;
  const choicesRef = useRef(choices);
  choicesRef.current = choices;
  const [planMode, setPlanMode] = useState(false);
  const planRef = useRef(false);
  planRef.current = planMode;
  const skipPlanRef = useRef(false);
  const [checkpoints, setCheckpoints] = useState<AssistantCheckpoint[]>([]);
  const [editMode, setEditModeState] = useState<EditMode>("ask");
  const editModeRef = useRef<EditMode>("ask");
  editModeRef.current = editMode;

  const changeEditMode = useCallback(
    (mode: EditMode) => {
      editModeRef.current = mode;
      setEditModeState(mode);
      threadSession.setEditMode(mode).catch(() => {
        // Show the mode that is saved: it is the one a reopen would load.
        if (editModeRef.current === mode) {
          const saved = threadSession.savedEditMode();
          editModeRef.current = saved;
          setEditModeState(saved);
        }
        toast.error(
          "Couldn’t save the edit mode for this conversation, so it stays as it was.",
        );
      });
    },
    [threadSession],
  );
  const onModeCommand = useCallback(
    (name: string): string => {
      if (!name)
        return `Edit mode: ${EDIT_MODE_LABEL[editModeRef.current]}. ${EDIT_MODE_REPLY[editModeRef.current]} Use /mode ask, /mode auto or /mode read to change it.`;
      const mode = editModeFromName(name);
      if (!mode) return "Use /mode ask, /mode auto or /mode read.";
      changeEditMode(mode);
      return `Edit mode: ${EDIT_MODE_LABEL[mode]}. ${EDIT_MODE_REPLY[mode]}`;
    },
    [changeEditMode],
  );

  const togglePlan = useCallback(() => {
    const next = !planRef.current;
    planRef.current = next;
    setPlanMode(next);
    threadSession.setPlanMode(next).catch(() => {
      toast.error("Couldn’t save plan mode for this conversation.");
    });
    return next;
  }, [threadSession]);
  const onPlanCommand = useCallback(
    (): string =>
      togglePlan()
        ? "Plan mode is on. I’ll outline a scene for your approval before writing it."
        : "Plan mode is off. I’ll write when you ask.",
    [togglePlan],
  );

  const selectModel = useCallback(
    (id: string | null) => {
      setStoredModel(id);
      writeLastModel(window.localStorage, id);
      threadSession.setModel(id).catch(() => {
        toast.error("Couldn’t save the model for this conversation.");
      });
    },
    [threadSession],
  );
  const selectModelRef = useRef(selectModel);
  selectModelRef.current = selectModel;

  const onModelCommand = useCallback((name: string): string => {
    const { models, defaultId } = choicesRef.current;
    if (models.length === 0)
      return "Model choice isn’t available right now. The default model will answer.";
    if (!name) {
      setPickerOpen(true);
      return "Choose a model from the menu under the message box.";
    }
    if (name.toLowerCase() === "default") {
      selectModelRef.current(null);
      const fallback = models.find((model) => model.id === defaultId);
      return `Switched to the default model${fallback ? ` (${fallback.label})` : ""}.`;
    }
    const match = matchModel(name, models);
    if (!match)
      return `No single model matches “${name}”. Type /model to see the list.`;
    selectModelRef.current(match.id);
    return `Switched to ${match.label}. Later messages in this conversation use it.`;
  }, []);

  const onRememberCommand = useCallback(
    async (note: string): Promise<string> => {
      try {
        const { message, saved } = await rememberNote(
          storyId,
          note,
          storyMemoryRepo,
        );
        if (saved) queryClient.setQueryData(memoryQueryKey(storyId), saved);
        return message;
      } catch {
        return "Couldn’t save that to story memory. Try again in a moment.";
      }
    },
    [queryClient, storyId],
  );

  useEffect(() => {
    let live = true;
    void threadSession
      .loadExisting()
      .then((thread) => {
        if (!live) return;
        setActiveTitle(thread?.title ?? null);
        if (thread) {
          setStoredModel(thread.model ?? null);
          setPlanMode(Boolean(thread.planMode));
          setEditModeState(thread.editMode ?? "ask");
          void threadSession
            .checkpoints()
            .then((list) => live && setCheckpoints(list))
            .catch(() => undefined);
        } else {
          // A new conversation starts on the writer's last choice.
          const last = readLastModel(window.localStorage);
          setStoredModel(last);
          if (last) void threadSession.setModel(last);
        }
      })
      .catch(() => {
        if (live) setStoredModel(null);
      });
    return () => {
      live = false;
    };
  }, [threadSession]);
  const endpoint = import.meta.env.DEV
    ? "/assistant-run/assistantRun"
    : getFunctionUrl("assistantRun");
  const adapter = useMemo(
    () =>
      createAssistantAdapter({
        storyId,
        activeRequest,
        actionLedger,
        editsEnabled: EDITOR_ACTIONS_PRESENTED,
        onModelCommand,
        onRememberCommand,
        onPlanCommand,
        onModeCommand,
        onClearCommand: () => {
          // After this reply is saved, so it lands in the old conversation.
          window.setTimeout(() => onSelect({ mode: "new", nonce: Date.now() }));
          return "Started a new conversation. This one stays in your history, and story memory carries over.";
        },
        takePlanMode: () => {
          if (skipPlanRef.current) {
            skipPlanRef.current = false;
            return false;
          }
          return planRef.current;
        },
        onVoiceUpdated: (changeId) => {
          void queryClient.invalidateQueries({
            queryKey: ["story-voice", storyId],
          });
          void queryClient.invalidateQueries({
            queryKey: ["story-voice-history", storyId],
          });
          toast("Voice updated", {
            action: {
              label: "Review",
              onClick: () => navigate(`/create/${storyId}/voice#${changeId}`),
            },
          });
        },
        transport: {
          endpoint,
          getIdToken: async () => auth.currentUser?.getIdToken() ?? null,
          getThreadId: () => threadSession.threadId(),
          getModel: () => modelRef.current,
          getEditMode: () => editModeRef.current,
          prepareEditorContext: async (mode) =>
            mode === "send"
              ? (editorBridge?.prepareSnapshot() ?? null)
              : (editorBridge?.getSnapshot() ?? null),
        },
      }),
    [
      actionLedger,
      editorBridge,
      endpoint,
      navigate,
      onModeCommand,
      onModelCommand,
      onPlanCommand,
      onSelect,
      onRememberCommand,
      queryClient,
      storyId,
      threadSession,
    ],
  );
  const runtime = useLocalRuntime(adapter, { adapters: { history } });

  useEffect(() => {
    window.localStorage.setItem(ASSISTANT_DOCK_WIDTH_KEY, String(dockWidth));
  }, [dockWidth]);

  const resizeDock = useCallback((clientX: number) => {
    setDockWidth(clampDockWidth(window.innerWidth - clientX));
  }, []);

  const beginResize = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      event.preventDefault();
      const previousCursor = document.body.style.cursor;
      const previousSelection = document.body.style.userSelect;
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const move = (pointerEvent: PointerEvent) =>
        resizeDock(pointerEvent.clientX);
      const finish = () => {
        document.removeEventListener("pointermove", move);
        document.removeEventListener("pointerup", finish);
        document.body.style.cursor = previousCursor;
        document.body.style.userSelect = previousSelection;
      };

      document.addEventListener("pointermove", move);
      document.addEventListener("pointerup", finish, { once: true });
    },
    [resizeDock],
  );

  useEffect(
    () => () => {
      activeRequest.current?.abort();
      runtime.thread.cancelRun();
    },
    [runtime],
  );

  useEffect(
    () =>
      auth.onAuthStateChanged((user) => {
        if (user) return;
        activeRequest.current?.abort();
        runtime.thread.cancelRun();
        runtime.thread.reset();
        actionLedger.clear();
        setDesktopOpen(false);
        setMobileOpen(false);
      }),
    [actionLedger, runtime, setDesktopOpen, setMobileOpen],
  );

  const navigateTo = useCallback(
    (to: string, state?: { assistantChapterId: string }) => {
      if (!isLgUp) setMobileOpen(false);
      navigate(to, state ? { state } : undefined);
    },
    [isLgUp, navigate, setMobileOpen],
  );
  const modelControl = useMemo<ModelControl>(
    () => ({
      choices,
      selectedId: effective.id,
      stale: effective.stale,
      select: selectModel,
      pickerOpen,
      setPickerOpen,
    }),
    [choices, effective.id, effective.stale, pickerOpen, selectModel],
  );
  const recordCheckpoint = useCallback(
    (messageKey: string, approvalId: string, items: CheckpointItem[]) => {
      if (items.length === 0) return;
      threadSession
        .recordCheckpoint({ messageKey, approvalId, items })
        .then((saved) =>
          setCheckpoints((current) => [
            ...current.filter((c) => c.id !== saved.id),
            saved,
          ]),
        )
        .catch(() => {
          toast.error(
            "The change was saved, but it can’t be rewound from the chat.",
          );
        });
    },
    [threadSession],
  );

  const rewind = useCallback(
    async ({ messageKey, messageKeys, retry }: RewindRequest) => {
      try {
        // Taking a turn back truncates every stored message from the writer's
        // one, on hidden reply branches too, so it rewinds that same range.
        const targets = retry
          ? checkpointsFrom(
              await threadSession.checkpoints(),
              await threadSession.messageKeysFrom(retry.messageKey),
              retry.messageKey,
            )
          : checkpointsFrom(checkpoints, messageKeys, messageKey);
        const outcomes = await rewindCheckpoints(
          storyId,
          targets,
          {
            world: storyWorldbuildingRepo,
            memory: storyMemoryRepo,
            chapters: {
              restoreOpen: async (chapterId, html, afterRevision) =>
                editorBridge
                  ? editorBridge.restoreChapter(chapterId, html, afterRevision)
                  : { status: "not_open" },
              read: (chapterId) =>
                storyWorkspaceRepo.getChapter(storyId, chapterId),
              write: async (chapter, html) => {
                // Only the story id and owner stamp are read from the story.
                const story = { id: storyId, userId: chapter.userId } as Story;
                const saved = await storyWorkspaceRepo.updateChapter(
                  story,
                  chapter,
                  chapter.title,
                  html,
                );
                return saved.revision;
              },
            },
          },
          (checkpoint, results) =>
            threadSession.markRewound(checkpoint, results),
        );
        void queryClient.invalidateQueries({
          predicate: (query) => query.queryKey.includes(storyId),
        });
        toast(rewindSummary(outcomes));
        const kept = () =>
          toast.error(
            "Some changes are still in the story, so the turn was kept.",
          );
        if (retry && rewindLeftChanges(outcomes)) {
          kept();
        } else if (retry) {
          let thread: Awaited<ReturnType<typeof threadSession.truncateFrom>>;
          try {
            thread = await threadSession.truncateFrom(retry.messageKey);
          } catch (error) {
            // Story-data refuses while a checkpoint in the range is still open.
            if (!(error instanceof StoryDataConflictError)) throw error;
            kept();
            setCheckpoints(await threadSession.checkpoints());
            return;
          }
          openAssistantWith({ storyId, prompt: retry.text });
          onSelect({ mode: "thread", threadId: thread.id, reload: Date.now() });
          return;
        }
        setCheckpoints(await threadSession.checkpoints());
      } catch {
        toast.error("The rewind did not finish. Reload and check your story.");
        setCheckpoints(await threadSession.checkpoints().catch(() => []));
      }
    },
    [checkpoints, editorBridge, onSelect, queryClient, storyId, threadSession],
  );

  const editModeControl = useMemo<EditModeControl>(
    () => ({
      mode: editMode,
      cycle: () => changeEditMode(nextEditMode(editModeRef.current)),
    }),
    [changeEditMode, editMode],
  );

  const planControl = useMemo<PlanControl>(
    () => ({
      on: planMode,
      toggle: () => void togglePlan(),
      skipOnce: () => {
        skipPlanRef.current = true;
      },
    }),
    [planMode, togglePlan],
  );
  const panelContext = useMemo(
    () => ({
      storyId,
      navigateTo,
      actionLedger,
      composerAutoFocus,
      model: modelControl,
      plan: planControl,
      editMode: editModeControl,
      checkpoints,
      recordCheckpoint,
      rewind,
      isRestored,
    }),
    [
      actionLedger,
      checkpoints,
      composerAutoFocus,
      editModeControl,
      isRestored,
      modelControl,
      navigateTo,
      planControl,
      recordCheckpoint,
      rewind,
      storyId,
    ],
  );

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <AssistantPanelContext.Provider value={panelContext}>
        {isLgUp ? (
          desktopOpen ? (
            <aside
              data-cy="assistant-panel"
              {...tourAnchor("assistant")}
              aria-label="Story assistant workspace"
              className="relative h-full min-h-0 shrink-0 border-l border-ns-border bg-ns-bg text-ns-ink shadow-[-16px_0_40px_rgba(52,42,31,0.045)]"
              style={{ width: `${dockWidth}px` }}
            >
              <button
                type="button"
                role="separator"
                aria-label="Resize story assistant"
                aria-orientation="vertical"
                aria-valuemin={MIN_DOCK_WIDTH}
                aria-valuemax={MAX_DOCK_WIDTH}
                aria-valuenow={Math.round(dockWidth)}
                onPointerDown={beginResize}
                onKeyDown={(event) => {
                  if (event.key === "ArrowLeft") {
                    event.preventDefault();
                    setDockWidth((width) => clampDockWidth(width + 24));
                  }
                  if (event.key === "ArrowRight") {
                    event.preventDefault();
                    setDockWidth((width) => clampDockWidth(width - 24));
                  }
                }}
                className="group absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize touch-none outline-none focus-visible:ring-2 focus-visible:ring-ns-accent"
              >
                <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-transparent transition-colors group-hover:bg-ns-accent/40 group-focus-visible:bg-ns-accent" />
              </button>
              <AssistantSurface
                docked
                onClose={() => setDesktopOpen(false)}
                session={threadSession}
                target={target}
                activeTitle={activeTitle}
                onSelect={onSelect}
              />
            </aside>
          ) : (
            <AssistantRail onOpen={() => setDesktopOpen(true)} />
          )
        ) : (
          <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
            <Dialog.Trigger asChild>
              <AssistantFab />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 motion-reduce:animate-none" />
              <Dialog.Content
                data-cy="assistant-panel"
                aria-describedby="assistant-panel-description"
                className="fixed inset-0 z-50 overflow-hidden bg-ns-bg text-ns-ink shadow-ns-xl outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right motion-reduce:animate-none"
              >
                <AssistantSurface
                  docked={false}
                  onClose={() => setMobileOpen(false)}
                  session={threadSession}
                  target={target}
                  activeTitle={activeTitle}
                  onSelect={onSelect}
                />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        )}
      </AssistantPanelContext.Provider>
    </AssistantRuntimeProvider>
  );
}

function AssistantSurface({
  docked,
  onClose,
  session,
  target,
  activeTitle,
  onSelect,
}: {
  docked: boolean;
  onClose: () => void;
  session: AssistantThreadSession;
  target: ConversationTarget;
  activeTitle: string | null;
  onSelect: (target: ConversationTarget) => void;
}) {
  const [tab, setTab] = useState<AssistantTab>("chat");
  const panelStoryId = useContext(AssistantPanelContext)?.storyId;
  const pendingPrompt = usePendingPrompt();
  useEffect(() => {
    if (panelStoryId && pendingPrompt?.storyId === panelStoryId) setTab("chat");
  }, [panelStoryId, pendingPrompt]);
  const description = EDITOR_ACTIONS_PRESENTED
    ? "Reads with you · previews every change before it reaches the manuscript"
    : "Knows your story · reads along without changing your writing";

  const selectAndReturn = (next: ConversationTarget) => {
    setTab("chat");
    onSelect(next);
  };

  return (
    <section className="flex h-full min-h-0 flex-col overflow-hidden bg-ns-bg">
      <header className="relative shrink-0 overflow-hidden border-b border-ns-border bg-ns-surface px-4 pb-2.5 pt-[max(0.8rem,env(safe-area-inset-top))]">
        <div className="pointer-events-none absolute -right-12 -top-16 h-32 w-32 rounded-full bg-ns-accent-subtle blur-2xl" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ns-accent text-white shadow-ns-sm">
              <Sparkles className="h-3 w-3" />
            </span>
            {docked ? (
              <h2
                id="assistant-panel-title"
                className="truncate font-heading text-lg font-semibold text-ns-ink"
              >
                Story assistant
              </h2>
            ) : (
              <Dialog.Title
                id="assistant-panel-title"
                className="truncate font-heading text-lg font-semibold text-ns-ink"
              >
                Story assistant
              </Dialog.Title>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={
              docked ? "Collapse story assistant" : "Close story assistant"
            }
            data-cy="assistant-close"
            className="shrink-0 rounded-full p-1.5 text-ns-ink-muted transition-colors hover:bg-ns-surface-hover hover:text-ns-ink"
          >
            {docked ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <X className="h-4 w-4" />
            )}
          </button>
        </div>
        {docked ? null : (
          <Dialog.Description
            id="assistant-panel-description"
            className="sr-only"
          >
            {description}
          </Dialog.Description>
        )}
        <div className="relative">
          <AssistantTabs value={tab} onChange={setTab} />
        </div>
      </header>

      <ThreadPrimitive.Root className="flex min-h-0 flex-1 flex-col">
        <ThreadPrimitive.Viewport
          className={`relative flex-1 overflow-y-auto scroll-smooth bg-[radial-gradient(circle_at_top_right,var(--ns-accent-subtle),transparent_34%)] motion-reduce:scroll-auto ${
            tab === "chat" ? "" : "hidden"
          }`}
        >
          <EmptyAssistant />
          <ThreadPrimitive.Messages
            components={{ Message: AssistantMessage }}
          />
          <ThreadPrimitive.ViewportFooter className="sticky bottom-3 flex justify-center">
            <ThreadPrimitive.ScrollToBottom
              aria-label="Scroll to latest message"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-ns-border bg-ns-elevated text-ns-ink-secondary shadow-ns transition-colors hover:text-ns-accent"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </ThreadPrimitive.ScrollToBottom>
          </ThreadPrimitive.ViewportFooter>
        </ThreadPrimitive.Viewport>
        {tab === "history" ? (
          <AssistantThreadList
            session={session}
            target={target}
            onSelect={selectAndReturn}
          />
        ) : null}
        <AssistantFooter
          tab={tab}
          activeTitle={activeTitle}
          target={target}
          onSelect={selectAndReturn}
        />
      </ThreadPrimitive.Root>
    </section>
  );
}
