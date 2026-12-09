import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import {
  useAuiState,
  type ToolCallMessagePartProps,
} from "@assistant-ui/react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Circle,
  LoaderCircle,
  ListChecks,
  Plus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  LIMITS,
  scenePlanSchema,
  type ScenePlan,
} from "@novelsync/assistant-contracts";
import type { EditorActionLedger } from "./editorActionLedger";
import {
  addBeat,
  approvablePlan,
  beatProgress,
  moveBeat,
  plotEventPrompt,
  removeBeat,
  withBeat,
  type BeatStatus,
} from "./scenePlan";
import { objectValue, proposalArgs } from "./toolParts";

const noopSubscribe = () => () => undefined;
const zeroVersion = () => 0;

const field =
  "w-full rounded-ns border border-ns-border bg-ns-bg px-2.5 py-1.5 font-ui text-xs text-ns-ink outline-none focus:border-ns-accent focus:ring-2 focus:ring-[var(--ns-ring)] disabled:opacity-60";

export function ProposeScenePlanCard({
  status,
  result,
}: ToolCallMessagePartProps) {
  if (objectValue(result)?.accepted === false) return null;
  return (
    <div className="my-2 flex items-center gap-2 rounded-ns border border-ns-gold/30 bg-amber-500/5 px-3 py-2 font-ui text-[11px] text-ns-ink-secondary">
      {status.type === "running" ? (
        <LoaderCircle className="h-3.5 w-3.5 animate-spin text-ns-gold" />
      ) : (
        <ListChecks className="h-3.5 w-3.5 text-ns-gold" />
      )}
      {status.type === "running" ? "Outlining the scene…" : "Scene plan ready"}
    </div>
  );
}

/** Beat parts are shown as the plan card's checklist, not on their own. */
export function DraftPlanBeatPart() {
  return null;
}

function BeatIcon({ status }: { status: BeatStatus }) {
  if (status === "writing")
    return <LoaderCircle className="h-3.5 w-3.5 animate-spin text-ns-gold" />;
  if (status === "written")
    return <Check className="h-3.5 w-3.5 text-emerald-600" />;
  if (status === "failed")
    return <X className="h-3.5 w-3.5 text-ns-destructive" />;
  return <Circle className="h-3 w-3 text-ns-ink-muted" />;
}

export function DraftScenePlanCard({
  args,
  approval,
  respondToApproval,
  ledger,
  sendOutsidePlan,
}: ToolCallMessagePartProps & {
  ledger: EditorActionLedger | undefined;
  sendOutsidePlan: ((text: string) => void) | undefined;
}) {
  const content = useAuiState((state) => state.message.content);
  const isLast = useAuiState((state) => state.message.isLast);
  const running = useAuiState((state) => state.thread.isRunning);
  useSyncExternalStore(
    ledger?.subscribe ?? noopSubscribe,
    ledger?.getVersion ?? zeroVersion,
    ledger?.getVersion ?? zeroVersion,
  );
  const approvalId = approval?.id;
  const action = ledger && approvalId ? ledger.get(approvalId) : null;
  const proposalId = objectValue(args)?.proposalId;
  const proposal = useMemo<ScenePlan | null>(() => {
    const parsed = scenePlanSchema.safeParse(
      proposalArgs(content, "propose_scene_plan", proposalId),
    );
    return parsed.success ? parsed.data : null;
  }, [content, proposalId]);

  const [edited, setEdited] = useState<ScenePlan | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const plan = edited ?? proposal;

  const resolvedAction = action?.status === "resolved" ? action : null;
  const decided = approval?.approved !== undefined || Boolean(resolvedAction);
  const expired = !decided && !isLast;
  const editable =
    Boolean(plan && ledger && approvalId) && !decided && !expired;
  const approved =
    resolvedAction?.decision === "approved" || approval?.approved === true;
  // After a reload the ledger is empty, so beats come back from the draft parts.
  const drafted = useMemo(
    () =>
      content.flatMap((part) =>
        part.type === "tool-call" && part.toolName === "draft_plan_beat"
          ? [String(objectValue(part.args)?.summary ?? "")]
          : [],
      ),
    [content],
  );
  const shownBeats =
    resolvedAction?.plan?.beats.map((beat) => beat.summary) ??
    (approved && drafted.length ? drafted : plan?.beats.map((b) => b.summary));
  const progress = beatProgress(content, shownBeats?.length ?? 0);
  const check = plan ? approvablePlan(plan) : null;
  const problem = check && "problem" in check ? check.problem : null;

  const decide = useCallback(
    async (
      decision: "approved" | "rejected" | "revision_requested",
      note?: string,
    ) => {
      if (!ledger || !approvalId || decided) return;
      const ready = plan ? approvablePlan(plan) : null;
      if (decision === "approved" && !(ready && "plan" in ready)) return;
      ledger.resolve(approvalId, {
        decision,
        feedback: note,
        plan: ready && "plan" in ready ? ready.plan : undefined,
      });
      try {
        await respondToApproval({
          approved: decision === "approved",
          reason: decision,
        });
      } catch {
        ledger.reset(approvalId);
        toast.error("The decision could not be recorded. Please try again.");
      }
    },
    [approvalId, decided, ledger, plan, respondToApproval],
  );

  if (!plan) {
    return (
      <p className="my-3 rounded-ns border border-ns-border px-3 py-2 font-ui text-xs text-ns-destructive">
        The plan could not be matched safely.
      </p>
    );
  }
  const update = (next: ScenePlan) => setEdited(next);
  const decision = resolvedAction?.decision;
  const status = expired
    ? "This plan expired when the conversation moved on. Ask again for a fresh one."
    : decision === "revision_requested"
      ? "Notes sent. A revised plan follows."
      : decision === "rejected"
        ? "Plan set aside. Nothing was written."
        : approval?.approved === false
          ? "This plan was not drafted."
          : null;

  return (
    <section
      aria-label="Scene plan"
      data-cy="assistant-scene-plan"
      className="my-3 overflow-hidden rounded-[0.9rem] border border-ns-gold/35 bg-ns-elevated shadow-ns"
    >
      <header className="border-b border-ns-gold/25 px-4 py-3">
        <p className="font-ui text-[10px] font-semibold uppercase tracking-[0.14em] text-ns-gold">
          Scene plan · {plan.boundChapter.label}
        </p>
        {editable ? (
          <input
            aria-label="Scene title"
            value={plan.title}
            maxLength={LIMITS.planTitleChars}
            onChange={(e) => update({ ...plan, title: e.target.value })}
            className={`${field} mt-1 font-heading text-base font-semibold`}
          />
        ) : (
          <h4 className="mt-0.5 font-heading text-base font-semibold text-ns-ink">
            {plan.title}
          </h4>
        )}
      </header>

      <div className="space-y-3 px-4 py-3">
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <label className="font-ui text-[10px] uppercase tracking-wide text-ns-ink-secondary">
            Point of view
            {editable ? (
              <input
                value={plan.pointOfView ?? ""}
                maxLength={LIMITS.entityShortChars}
                placeholder="Match the chapter"
                onChange={(e) =>
                  update({ ...plan, pointOfView: e.target.value })
                }
                className={`${field} mt-1 normal-case tracking-normal`}
              />
            ) : (
              <p className="mt-1 font-ui text-xs normal-case tracking-normal text-ns-ink">
                {plan.pointOfView ?? "Match the chapter"}
              </p>
            )}
          </label>
          <label className="font-ui text-[10px] uppercase tracking-wide text-ns-ink-secondary">
            Words
            {editable ? (
              <input
                type="number"
                min={LIMITS.planMinWords}
                max={LIMITS.planMaxWords}
                step={50}
                value={plan.targetWords}
                onChange={(e) =>
                  update({ ...plan, targetWords: Number(e.target.value) })
                }
                className={`${field} mt-1 w-24`}
              />
            ) : (
              <p className="mt-1 font-ui text-xs text-ns-ink">
                ~{plan.targetWords.toLocaleString()}
              </p>
            )}
          </label>
        </div>

        <ol className="space-y-1.5" aria-label="Beats">
          {editable
            ? plan.beats.map((beat, index) => (
                <li key={index} className="flex items-start gap-1.5">
                  <span className="mt-1.5 w-4 font-ui text-xs text-ns-ink-muted">
                    {index + 1}.
                  </span>
                  <textarea
                    aria-label={`Beat ${index + 1}`}
                    value={beat.summary}
                    rows={2}
                    maxLength={LIMITS.planBeatChars}
                    onChange={(e) =>
                      update(withBeat(plan, index, e.target.value))
                    }
                    className={`${field} resize-y`}
                  />
                  <div className="flex flex-col">
                    <button
                      type="button"
                      aria-label={`Move beat ${index + 1} up`}
                      disabled={index === 0}
                      onClick={() => update(moveBeat(plan, index, -1))}
                      className="p-0.5 text-ns-ink-muted hover:text-ns-ink disabled:opacity-30"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move beat ${index + 1} down`}
                      disabled={index === plan.beats.length - 1}
                      onClick={() => update(moveBeat(plan, index, 1))}
                      className="p-0.5 text-ns-ink-muted hover:text-ns-ink disabled:opacity-30"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove beat ${index + 1}`}
                      disabled={plan.beats.length <= 1}
                      onClick={() => update(removeBeat(plan, index))}
                      className="p-0.5 text-ns-ink-muted hover:text-ns-destructive disabled:opacity-30"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </li>
              ))
            : shownBeats?.map((summary, index) => (
                <li
                  key={index}
                  className="flex items-start gap-2 font-ui text-xs leading-5 text-ns-ink"
                >
                  <span className="mt-1 flex w-4 justify-center">
                    {approved ? (
                      <BeatIcon status={progress[index]} />
                    ) : (
                      <span className="text-ns-ink-muted">{index + 1}.</span>
                    )}
                  </span>
                  {summary}
                </li>
              ))}
        </ol>
        {editable && plan.beats.length < LIMITS.planBeats && (
          <button
            type="button"
            onClick={() => update(addBeat(plan))}
            className="inline-flex items-center gap-1 font-ui text-xs text-ns-accent"
          >
            <Plus className="h-3 w-3" /> Add beat
          </button>
        )}

        {editable ? (
          <textarea
            aria-label="Notes for the draft"
            value={plan.notes ?? ""}
            rows={2}
            maxLength={LIMITS.planNotesChars}
            placeholder="Notes for the draft (optional)"
            onChange={(e) => update({ ...plan, notes: e.target.value })}
            className={`${field} resize-y`}
          />
        ) : (
          plan.notes && (
            <p className="font-ui text-[11px] leading-4 text-ns-ink-muted">
              {plan.notes}
            </p>
          )
        )}

        {status && (
          <p
            role="status"
            className="rounded-ns bg-ns-surface px-3 py-2 font-ui text-xs text-ns-ink-secondary"
          >
            {status}
          </p>
        )}
        {editable && problem && (
          <p role="alert" className="font-ui text-xs text-ns-destructive">
            {problem}
          </p>
        )}

        {editable && feedback !== null && (
          <div className="space-y-2">
            <textarea
              aria-label="What should change"
              value={feedback}
              maxLength={LIMITS.summaryChars}
              autoFocus
              placeholder="What should change in the plan?"
              onChange={(e) => setFeedback(e.target.value)}
              className={`${field} min-h-16 resize-y`}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="rounded-ns px-2.5 py-1.5 font-ui text-xs text-ns-ink-secondary hover:bg-ns-surface-hover"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!feedback.trim()}
                onClick={() =>
                  void decide("revision_requested", feedback.trim())
                }
                className="rounded-ns bg-ns-ink px-2.5 py-1.5 font-ui text-xs font-semibold text-ns-bg disabled:opacity-40"
              >
                Send note
              </button>
            </div>
          </div>
        )}

        {editable && feedback === null && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-cy="assistant-plan-approve"
              disabled={Boolean(problem)}
              onClick={() => void decide("approved")}
              className="inline-flex items-center gap-1.5 rounded-ns bg-ns-accent px-3 py-2 font-ui text-xs font-semibold text-white shadow-ns-sm hover:bg-ns-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Check className="h-3.5 w-3.5" />
              Approve &amp; write
            </button>
            <button
              type="button"
              onClick={() => setFeedback("")}
              className="rounded-ns border border-ns-border-strong px-3 py-2 font-ui text-xs font-semibold text-ns-ink-secondary hover:bg-ns-surface-hover"
            >
              Ask for changes
            </button>
            <button
              type="button"
              data-cy="assistant-plan-reject"
              onClick={() => void decide("rejected")}
              className="rounded-ns px-2 py-2 font-ui text-xs text-ns-ink-secondary hover:bg-ns-surface-hover"
            >
              Set aside
            </button>
          </div>
        )}

        {approved && !running && isLast && sendOutsidePlan && (
          <button
            type="button"
            onClick={() =>
              sendOutsidePlan(plotEventPrompt(resolvedAction?.plan ?? plan))
            }
            className="inline-flex items-center gap-1 font-ui text-xs text-ns-accent underline"
          >
            Add as plot event
          </button>
        )}
      </div>
    </section>
  );
}
