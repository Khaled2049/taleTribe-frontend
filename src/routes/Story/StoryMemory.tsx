import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  StoryDataConflictError,
  STORY_MEMORY_LIMITS,
  STORY_MEMORY_SECTIONS,
  storyMemoryRepo,
  type StoryMemoryEntry,
  type StoryMemorySection,
} from "@novelsync/story-data-client";
import {
  MEMORY_SECTION_HINTS,
  MEMORY_SECTION_LABELS,
  memoryProblem,
  memoryQueryKey,
} from "@/lib/storyMemory";

const field =
  "w-full rounded-ns border border-ns-border bg-ns-surface px-3 py-2 font-body text-sm text-ns-ink focus:outline-none focus:border-ns-accent disabled:opacity-60";

const sameEntries = (a: StoryMemoryEntry[], b: StoryMemoryEntry[]) =>
  a.length === b.length &&
  a.every(
    (entry, index) =>
      entry.id === b[index].id &&
      entry.section === b[index].section &&
      entry.text.trim() === b[index].text.trim(),
  );

export default function StoryMemory() {
  const { storyId } = useParams<{ storyId: string }>();
  const queryClient = useQueryClient();
  const memory = useQuery({
    queryKey: memoryQueryKey(storyId ?? ""),
    queryFn: ({ signal }) => storyMemoryRepo.get(storyId!, signal),
    enabled: Boolean(storyId),
  });
  // The draft keeps the revision it was made from, so a save after memory
  // changed elsewhere is refused rather than overwriting that change.
  const [draft, setDraft] = useState<{
    revision: number;
    entries: StoryMemoryEntry[];
  } | null>(null);
  const [conflict, setConflict] = useState(false);
  const saved = memory.data?.entries;
  const entries = draft?.entries ?? saved ?? [];
  const dirty =
    draft !== null && saved !== undefined && !sameEntries(draft.entries, saved);
  const problem = dirty ? memoryProblem(entries) : null;
  const total = entries.reduce(
    (sum, entry) => sum + [...entry.text.trim()].length,
    0,
  );

  // A save elsewhere (an accepted suggestion, /remember) refreshes a clean page.
  useEffect(() => {
    if (draft && saved && sameEntries(draft.entries, saved)) setDraft(null);
  }, [draft, saved]);

  const save = useMutation({
    mutationFn: () =>
      storyMemoryRepo.save(
        storyId!,
        draft?.revision ?? memory.data!.revision,
        entries,
      ),
    onSuccess: (result) => {
      setConflict(false);
      setDraft(null);
      queryClient.setQueryData(memoryQueryKey(storyId!), result);
      toast.success("Story memory saved");
    },
    onError: (error) => {
      if (error instanceof StoryDataConflictError) {
        setConflict(true);
        toast.error("Story memory changed elsewhere. Load the latest version.");
      } else {
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not save story memory",
        );
      }
    },
  });

  const edit = (next: StoryMemoryEntry[]) =>
    setDraft({
      revision: draft?.revision ?? memory.data!.revision,
      entries: next,
    });
  const update = (id: string, patch: Partial<StoryMemoryEntry>) =>
    edit(
      entries.map((entry) =>
        entry.id === id ? { ...entry, ...patch } : entry,
      ),
    );
  const add = (section: StoryMemorySection) =>
    edit([
      ...entries,
      { id: crypto.randomUUID(), section, text: "", origin: "writer" },
    ]);
  const remove = (id: string) =>
    edit(entries.filter((entry) => entry.id !== id));

  return (
    <div className="h-full overflow-y-auto bg-ns-bg px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="border-b border-ns-border pb-6">
          <h1 className="font-body text-3xl text-ns-ink">Story memory</h1>
          <p className="mt-3 max-w-2xl font-body text-sm leading-relaxed text-ns-ink-secondary">
            Facts and rules the writing assistant keeps in mind on every reply.
            Keep each entry short. In the assistant, type{" "}
            <code className="font-ui text-ns-ink">/remember</code> to add one,
            or accept a suggestion it makes. Memory stays private to this story.
          </p>
        </header>

        {memory.isPending && (
          <p className="text-sm text-ns-ink-secondary">Loading story memory…</p>
        )}
        {memory.isError && (
          <div role="alert" className="space-y-3 text-sm text-ns-ink">
            <p>Could not load story memory.</p>
            <button
              type="button"
              onClick={() => void memory.refetch()}
              className="text-ns-accent underline"
            >
              Try again
            </button>
          </div>
        )}

        {memory.data &&
          STORY_MEMORY_SECTIONS.map((section) => {
            const inSection = entries.filter(
              (entry) => entry.section === section,
            );
            return (
              <section
                key={section}
                aria-labelledby={`memory-${section}`}
                data-cy={`memory-section-${section}`}
                className="space-y-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div>
                    <h2
                      id={`memory-${section}`}
                      className="font-body text-xl text-ns-ink"
                    >
                      {MEMORY_SECTION_LABELS[section]}
                    </h2>
                    <p className="mt-1 text-sm text-ns-ink-secondary">
                      {MEMORY_SECTION_HINTS[section]}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={entries.length >= STORY_MEMORY_LIMITS.entries}
                    onClick={() => add(section)}
                    className="font-ui text-sm font-medium text-ns-accent underline disabled:opacity-50"
                  >
                    Add
                  </button>
                </div>
                {inSection.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-ns border border-ns-border bg-ns-surface p-3"
                  >
                    <textarea
                      aria-label={`${MEMORY_SECTION_LABELS[section]} entry`}
                      value={entry.text}
                      rows={2}
                      maxLength={STORY_MEMORY_LIMITS.entryChars}
                      onChange={(event) =>
                        update(entry.id, { text: event.target.value })
                      }
                      className={field}
                    />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-3 font-ui text-xs">
                      <label className="flex items-center gap-2 text-ns-ink-secondary">
                        Section
                        <select
                          value={entry.section}
                          onChange={(event) =>
                            update(entry.id, {
                              section: event.target.value as StoryMemorySection,
                            })
                          }
                          className="rounded-ns border border-ns-border bg-ns-surface px-2 py-1 text-ns-ink dark:[color-scheme:dark]"
                        >
                          {STORY_MEMORY_SECTIONS.map((option) => (
                            <option key={option} value={option}>
                              {MEMORY_SECTION_LABELS[option]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <span className="flex items-center gap-4">
                        {entry.origin === "assistant" && (
                          <span className="text-ns-ink-muted">
                            Suggested by assistant
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => remove(entry.id)}
                          className="text-ns-ink-secondary underline hover:text-ns-destructive"
                        >
                          Remove
                        </button>
                      </span>
                    </div>
                  </div>
                ))}
              </section>
            );
          })}

        {memory.data && (
          <footer className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-ns-border bg-ns-bg py-4">
            <p className="font-ui text-xs text-ns-ink-muted">
              {entries.length} of {STORY_MEMORY_LIMITS.entries} entries ·{" "}
              {total.toLocaleString()} of{" "}
              {STORY_MEMORY_LIMITS.totalChars.toLocaleString()} characters
            </p>
            <div className="flex items-center gap-3">
              {problem && (
                <p role="alert" className="font-ui text-xs text-ns-destructive">
                  {problem}
                </p>
              )}
              {conflict ? (
                <button
                  type="button"
                  onClick={() => {
                    setConflict(false);
                    setDraft(null);
                    void memory.refetch();
                  }}
                  className="rounded-ns border border-ns-border px-4 py-2 font-ui text-sm text-ns-ink"
                >
                  Load latest
                </button>
              ) : (
                <>
                  {dirty && (
                    <button
                      type="button"
                      onClick={() => setDraft(null)}
                      className="font-ui text-sm text-ns-ink-secondary underline"
                    >
                      Discard
                    </button>
                  )}
                  <button
                    type="button"
                    data-cy="memory-save"
                    disabled={!dirty || Boolean(problem) || save.isPending}
                    onClick={() => save.mutate()}
                    className="rounded-ns bg-ns-accent px-4 py-2 font-ui text-sm font-medium text-white hover:bg-ns-accent-hover disabled:opacity-50"
                  >
                    {save.isPending ? "Saving…" : "Save memory"}
                  </button>
                </>
              )}
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}
