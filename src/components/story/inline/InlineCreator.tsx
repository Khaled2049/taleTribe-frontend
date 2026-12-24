import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { auth } from "@novelsync/platform-auth";
import {
  LIMITS,
  type InlineTarget,
  type StoryChange,
} from "@novelsync/assistant-contracts";
import { storyWorldbuildingRepo } from "@novelsync/story-data-client";
import { getFunctionUrl } from "@/cloudFunctions";
import { queryKeys } from "@/hooks/queries/queryKeys";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { streamAssistantRun } from "@/components/chat/assistantTransport";
import { editTarget } from "./editTarget";
import { eventSaveQueueFor } from "@/components/plot/useEventSaveQueue";
import {
  applyStoryChanges,
  currentTarget,
  type StorySnapshot,
} from "@/components/chat/storyChangeApply";
import { DraftFields, type PlotChoices } from "./DraftFields";
import {
  draftPrompt,
  readDrafts,
  validateDrafts,
  type DraftKind,
} from "./drafts";

const copy = {
  character: {
    placeholder: "Describe new characters or edit “Name”…",
    title: "Characters",
    hint: "Draft up to five characters at once.",
  },
  place: {
    placeholder: "Describe new places or edit “Name”…",
    title: "Places",
    hint: "Draft up to five places at once.",
  },
  plot: {
    placeholder: "Describe a new plot line or edit “Name”…",
    title: "Plot",
    hint: "Draft a new plot line with up to four events.",
  },
};
const button =
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-ns px-3 py-2 font-ui text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";
const secondary =
  button + " border border-ns-border-strong hover:bg-ns-surface-hover";
const primary = button + " bg-ns-accent text-white hover:bg-ns-accent-hover";
type Props = PlotChoices &
  StorySnapshot & {
    editingId?: string | null;
    storyId: string;
    kind: DraftKind;
    onSaved?: (id: string) => void;
  };

export function InlineCreator({
  storyId,
  kind,
  onSaved,
  editingId,
  ...choices
}: Props) {
  const [target, setTarget] = useState<InlineTarget>();
  const [idea, setIdea] = useState("");
  const [revision, setRevision] = useState("");
  const [drafts, setDrafts] = useState<StoryChange[]>([]);
  const [selected, select] = useState(0);
  const [open, setOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  const queryClient = useQueryClient();
  const { isOnline } = useNetworkStatus();
  const busy = generating || saving;
  const current = drafts[selected];
  const { title, placeholder, hint } = copy[kind];
  useEffect(() => () => active.current?.abort(), []);

  async function generate(feedback = "") {
    if (active.current || !idea.trim() || busy) return;
    const request = new AbortController();
    active.current = request;
    setError("");
    setGenerating(true);
    try {
      const entry = current ? target : editTarget(kind, idea, choices);
      if (entry && entry.entityId === editingId)
        throw new Error(
          "Finish your manual edits before asking AI to edit this entry.",
        );
      const prompt = draftPrompt(idea, drafts, feedback);
      const events = streamAssistantRun(
        storyId,
        prompt,
        request.signal,
        {
          endpoint: import.meta.env.DEV
            ? "/assistant-run/assistantRun"
            : getFunctionUrl("assistantRun"),
          getIdToken: async () => auth.currentUser?.getIdToken() ?? null,
        },
        entry
          ? { mode: "edit_entry", inlineTarget: entry }
          : { mode: `create_${kind}` },
      );
      const next = await readDrafts(kind, events, entry);
      if (request.signal.aborted) return;
      setTarget(entry);
      setDrafts(next);
      select(0);
      setRevision("");
      setOpen(true);
    } catch (e) {
      if (!request.signal.aborted)
        setError(
          e instanceof Error && !(e instanceof TypeError)
            ? e.message
            : "Couldn’t reach Story Assistant. Try again.",
        );
    } finally {
      active.current = null;
      setGenerating(false);
    }
  }

  function discard() {
    setOpen(false);
    setDrafts([]);
    setTarget(undefined);
    setRevision("");
    setError("");
    select(0);
  }

  async function save() {
    if (busy) return;
    setSaving(true);
    setError("");
    try {
      if (target && target.entityId === editingId)
        throw new Error("Finish your manual edits first.");
      const changes = validateDrafts(kind, drafts, target);
      const results = await applyStoryChanges(
        storyId,
        { summary: title, changes },
        storyWorldbuildingRepo,
        {
          rejectExisting: true,
          hasUnsavedEdit: (id) =>
            eventSaveQueueFor(queryClient, storyId).local(id) !== null,
        },
      );
      const count = results.filter((r) => r.status === "applied").length;
      const key =
        kind === "plot"
          ? queryKeys.plots
          : kind === "place"
            ? queryKeys.places
            : queryKeys.characters;
      await queryClient.invalidateQueries({ queryKey: key.byStory(storyId) });
      if (count !== changes.length) {
        setDrafts(changes.slice(count));
        select(0);
        const reason =
          results[count]?.status === "stale"
            ? target
              ? "This entry has changed. Discard the draft and request a fresh edit."
              : "That name is already in use. Rename the draft and try again."
            : "Couldn’t save the next draft. Check your connection and try again.";
        setError((count ? `Saved ${count}. ` : "") + reason);
        return;
      }
      discard();
      setIdea("");
      toast.success(
        target
          ? `Updated ${current.label}`
          : kind === "plot"
            ? "Plot line saved"
            : count === 1
              ? `${changes[0].fields.name} saved`
              : `${count} ${kind}s saved`,
      );
      if (results[0].entityId) onSaved?.(results[0].entityId);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Check your drafts and try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  const notice = !isOnline
    ? "Connect to the internet to generate and save drafts."
    : error;
  const cancel = (
    <button
      type="button"
      className={secondary}
      onClick={() => active.current?.abort()}
    >
      <span role="status" className="sr-only">
        Generating drafts
      </span>
      <LoaderCircle size={14} className="animate-spin" />
      Cancel
    </button>
  );
  return (
    <section
      aria-label={title + " AI drafts"}
      className="shrink-0 border-b border-ns-border bg-ns-surface px-4 py-2.5 font-ui text-ns-ink"
    >
      <div className="flex items-center gap-2 rounded-ns-lg border border-ns-border-strong bg-ns-bg py-1 pl-3 pr-1 focus-within:border-ns-accent">
        <Sparkles size={16} aria-hidden className="shrink-0 text-ns-accent" />
        <textarea
          aria-label={placeholder}
          title={hint}
          rows={1}
          maxLength={LIMITS.messageChars}
          className="min-w-0 flex-1 resize-y bg-transparent py-1 text-sm leading-6 outline-none placeholder:text-ns-ink-muted"
          placeholder={placeholder}
          value={idea}
          onChange={(e) => {
            setIdea(e.target.value);
            setError("");
          }}
          readOnly={busy || !!current}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && isOnline) {
              e.preventDefault();
              if (current) setOpen(true);
              else void generate();
            }
          }}
        />
        {current ? (
          <button className={secondary} onClick={() => setOpen(true)}>
            Review drafts
          </button>
        ) : generating ? (
          cancel
        ) : (
          <button
            type="button"
            className={
              button +
              " bg-ns-accent-subtle text-ns-accent hover:bg-ns-surface-hover"
            }
            disabled={!idea.trim() || !isOnline}
            onClick={() => void generate()}
          >
            Generate<span className="hidden sm:inline"> with AI</span>
          </button>
        )}
      </div>
      {!open && notice && (
        <p className="mt-1 text-xs text-ns-destructive" role="alert">
          {notice}
        </p>
      )}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!busy) setOpen(next);
        }}
      >
        {current && (
          <DialogContent className="flex max-h-[92dvh] w-[96vw] max-w-3xl flex-col gap-0 overflow-hidden p-0">
            <header className="border-b border-ns-border px-5 py-4 pr-12">
              <DialogTitle>
                Review{" "}
                {target
                  ? `changes to ${current.label}`
                  : kind === "plot"
                    ? "plot line"
                    : drafts.length === 1
                      ? kind
                      : title.toLowerCase()}
              </DialogTitle>
              <DialogDescription className="mt-1">
                {target
                  ? "Only the fields shown here will change."
                  : "Edit before saving. Regenerating replaces these drafts."}
              </DialogDescription>
            </header>
            <div className="flex min-h-0 flex-col sm:flex-row">
              {!target && (
                <div className="flex shrink-0 gap-1 overflow-auto border-b border-ns-border bg-ns-bg p-2 sm:w-48 sm:flex-col sm:border-b-0 sm:border-r">
                  {drafts.map((d, i) => (
                    <button
                      key={i}
                      disabled={busy}
                      aria-pressed={selected === i}
                      onClick={() => select(i)}
                      className={`shrink-0 max-w-48 truncate rounded-ns px-3 py-2 text-left font-ui text-sm ${i === selected ? "bg-ns-accent-subtle font-medium text-ns-accent" : "hover:bg-ns-surface-hover"}`}
                    >
                      {kind === "plot" && (
                        <span className="block text-xs">
                          {i === 0 ? "Plot line" : `Event ${i}`}
                        </span>
                      )}
                      {d.fields.name || "Untitled"}
                    </button>
                  ))}
                </div>
              )}
              <div
                className="min-h-0 min-w-0 flex-1 overflow-y-auto p-5"
                key={selected}
              >
                <fieldset disabled={busy} className="min-w-0">
                  <DraftFields
                    {...choices}
                    draft={current}
                    previous={
                      target ? currentTarget(current, choices) : undefined
                    }
                    onEdit={(draft) =>
                      setDrafts(
                        drafts.map((d, i) => (i === selected ? draft : d)),
                      )
                    }
                  />
                  {drafts.length > (kind === "plot" ? 2 : 1) &&
                    !(kind === "plot" && selected === 0) && (
                      <button
                        className={button + " mt-3 text-ns-destructive"}
                        onClick={() => {
                          setDrafts(drafts.filter((_, i) => i !== selected));
                          select(Math.max(0, selected - 1));
                        }}
                      >
                        <Trash2 size={14} />
                        Remove from draft
                      </button>
                    )}
                </fieldset>
              </div>
            </div>
            <footer className="space-y-3 border-t border-ns-border bg-ns-surface px-4 py-3">
              <div className="flex items-center gap-2">
                <input
                  aria-label="Refinement instructions"
                  placeholder="What should change?"
                  className="min-w-0 flex-1 rounded-ns border border-ns-border bg-ns-bg px-3 py-2 font-ui text-sm"
                  value={revision}
                  disabled={busy}
                  onChange={(e) => setRevision(e.target.value)}
                />
                {generating ? (
                  cancel
                ) : (
                  <button
                    className={secondary}
                    disabled={busy || !isOnline}
                    title={
                      revision.trim()
                        ? "Revise all drafts"
                        : "Replace drafts using your original description"
                    }
                    onClick={() => void generate(revision)}
                  >
                    <RotateCcw size={13} />
                    {revision.trim() ? "Refine with AI" : "Regenerate"}
                  </button>
                )}
              </div>
              {notice && (
                <p className="text-xs text-ns-destructive" role="alert">
                  {notice}
                </p>
              )}
              <div className="flex items-center justify-between gap-2">
                <button
                  className={button + " text-ns-ink-secondary"}
                  disabled={busy}
                  onClick={discard}
                >
                  Discard drafts
                </button>
                <button
                  className={primary + " mr-8 sm:mr-0"}
                  disabled={busy || !isOnline}
                  onClick={() => void save()}
                >
                  {saving
                    ? "Saving…"
                    : target
                      ? "Save changes"
                      : kind === "plot"
                        ? "Save plot line"
                        : drafts.length === 1
                          ? `Save ${kind}`
                          : `Save ${drafts.length} ${kind}s`}
                </button>
              </div>
            </footer>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
