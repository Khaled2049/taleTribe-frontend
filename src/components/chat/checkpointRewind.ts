import {
  StoryDataConflictError,
  type AssistantCheckpoint,
  type Chapter,
  type Character,
  type CheckpointItem,
  type Place,
  type PlotEvent,
  type PlotLine,
  type RewindResult,
  type RewindStatus,
  type StoryMemoryEntry,
  type StoryWorldbuildingRepo,
  type storyMemoryRepo,
} from "@novelsync/story-data-client";
import type { ChapterRestore } from "@/components/editor/EditorBridge";

export type RewindDeps = {
  world: Pick<
    StoryWorldbuildingRepo,
    | "getCharacters"
    | "updateCharacter"
    | "deleteCharacter"
    | "getPlaces"
    | "updatePlace"
    | "deletePlace"
    | "getPlots"
    | "updatePlotMeta"
    | "deletePlot"
    | "updateEvent"
    | "deleteEvent"
  >;
  memory: Pick<typeof storyMemoryRepo, "get" | "save">;
  chapters: {
    /** Restores through the open editor, or "not_open". */
    restoreOpen: (
      chapterId: string,
      html: string,
      afterRevision: number,
    ) => Promise<ChapterRestore>;
    read: (chapterId: string) => Promise<Chapter | null>;
    /** Saves the chapter and returns the revision it was saved at. */
    write: (chapter: Chapter, html: string) => Promise<number | undefined>;
  };
};

export type ItemOutcome = { item: CheckpointItem; status: RewindStatus };

class Outcome extends Error {
  constructor(readonly status: RewindStatus) {
    super(status);
  }
}

/** The record as it stands now, refusing unless it is still what the turn wrote. */
function untouched<T extends { id: string; revision?: number }>(
  rows: T[],
  item: CheckpointItem,
): T {
  const current = rows.find((row) => row.id === item.entityId);
  if (!current) throw new Outcome("gone");
  if (current.revision !== item.afterRevision) throw new Outcome("conflict");
  return current;
}

// Each rewind returns the revision its write left the record at, so an older
// checkpoint of the same record can be undone next. Deletes return nothing.
type Rewound = Promise<number | undefined>;

async function rewindMemory(
  storyId: string,
  item: CheckpointItem,
  deps: RewindDeps,
): Rewound {
  const doc = await deps.memory.get(storyId);
  untouched(doc.entries, item);
  const before = item.before as StoryMemoryEntry | null;
  const entries = before
    ? doc.entries.map((entry) =>
        entry.id === item.entityId
          ? { ...entry, text: before.text, section: before.section }
          : entry,
      )
    : doc.entries.filter((entry) => entry.id !== item.entityId);
  const saved = await deps.memory.save(storyId, doc.revision, entries);
  return saved.entries.find((entry) => entry.id === item.entityId)?.revision;
}

async function rewindChapter(item: CheckpointItem, deps: RewindDeps): Rewound {
  const html = String(item.before?.html ?? "");
  const open = await deps.chapters.restoreOpen(
    item.entityId,
    html,
    item.afterRevision,
  );
  if (open.status !== "not_open") {
    if (open.status !== "restored") throw new Outcome(open.status);
    return open.revision;
  }
  const chapter = await deps.chapters.read(item.entityId);
  if (!chapter) throw new Outcome("gone");
  if (chapter.revision !== item.afterRevision) throw new Outcome("conflict");
  return deps.chapters.write(chapter, html);
}

async function rewindItem(
  storyId: string,
  item: CheckpointItem,
  deps: RewindDeps,
): Rewound {
  const { world } = deps;
  const create = item.op === "create";
  switch (item.kind) {
    case "chapter":
      return rewindChapter(item, deps);
    case "memory":
      return rewindMemory(storyId, item, deps);
    case "character": {
      const current = untouched(await world.getCharacters(storyId), item);
      if (create) {
        await world.deleteCharacter(storyId, current.id, current.revision);
        return;
      }
      const saved = await world.updateCharacter(storyId, {
        ...(item.before as unknown as Character),
        revision: current.revision,
      });
      return saved.revision;
    }
    case "place": {
      const current = untouched(await world.getPlaces(storyId), item);
      if (create) {
        await world.deletePlace(storyId, current.id, current.revision);
        return;
      }
      const saved = await world.updatePlace(storyId, {
        ...(item.before as unknown as Place),
        revision: current.revision,
      });
      return saved.revision;
    }
    case "plot": {
      const current = untouched(await world.getPlots(storyId), item);
      if (create) {
        // Deleting the line would take events the writer added since with it.
        if (current.events.length > 0) throw new Outcome("conflict");
        await world.deletePlot(storyId, current.id, current.revision);
        return;
      }
      const before = item.before as unknown as PlotLine;
      const saved = await world.updatePlotMeta(storyId, {
        ...current,
        name: before.name,
        description: before.description,
      });
      return saved.revision;
    }
    case "event": {
      const lines = await world.getPlots(storyId);
      const line = lines.find((x) => x.id === item.plotLineId);
      if (!line) throw new Outcome("gone");
      const current = untouched(line.events, item);
      if (create) {
        await world.deleteEvent(storyId, line.id, current.id, current.revision);
        return;
      }
      const saved = await world.updateEvent(storyId, line.id, {
        ...(item.before as unknown as PlotEvent),
        revision: current.revision,
      });
      return saved.revision;
    }
  }
}

/** The revision a record had before the turn wrote it, when the checkpoint kept it. */
function beforeRevision(item: CheckpointItem): number | undefined {
  const revision = item.before?.revision;
  return typeof revision === "number" ? revision : undefined;
}

/**
 * Undo checkpoints newest first, each item newest first. A record changed
 * since the turn wrote it is reported as a conflict and left alone.
 *
 * Every item's status is sent to `markRewound`. Story-data settles the
 * checkpoint only when none failed, so a failed item can be retried.
 *
 * Undoing a write saves the record again, at a new revision. When an older
 * checkpoint wrote the revision the newer one started from, nothing else
 * touched the record between them, so the older one is checked against the
 * revision this rewind left rather than the one it recorded.
 */
export async function rewindCheckpoints(
  storyId: string,
  checkpoints: AssistantCheckpoint[],
  deps: RewindDeps,
  markRewound: (
    checkpoint: AssistantCheckpoint,
    results: RewindResult[],
  ) => Promise<void>,
): Promise<ItemOutcome[]> {
  const outcomes: ItemOutcome[] = [];
  // Per record: the revision the last undo left, and the revision it restored.
  const chain = new Map<string, { revision: number; restored?: number }>();
  const ordered = [...checkpoints]
    .filter((checkpoint) => !checkpoint.rewoundAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const checkpoint of ordered) {
    // An earlier rewind that failed part-way left the checkpoint open. Only its
    // failed items run again; the others keep their result.
    const prior = new Map(
      (checkpoint.rewindResults ?? []).map((r) => [r.index, r.status]),
    );
    const results: RewindResult[] = [];
    for (let index = checkpoint.items.length - 1; index >= 0; index -= 1) {
      const item = checkpoint.items[index];
      const previous = prior.get(index);
      if (previous && previous !== "failed") {
        results.push({ index, status: previous });
        if (previous !== "restored") outcomes.push({ item, status: previous });
        continue;
      }
      const key = `${item.kind}:${item.entityId}`;
      const link = chain.get(key);
      const expected =
        link && link.restored === item.afterRevision
          ? { ...item, afterRevision: link.revision }
          : item;
      chain.delete(key);
      let status: RewindStatus = "restored";
      try {
        const revision = await rewindItem(storyId, expected, deps);
        if (revision !== undefined)
          chain.set(key, { revision, restored: beforeRevision(item) });
      } catch (error) {
        status =
          error instanceof Outcome
            ? error.status
            : error instanceof StoryDataConflictError
              ? "conflict"
              : "failed";
      }
      results.push({ index, status });
      outcomes.push({ item, status });
    }
    await markRewound(checkpoint, results);
  }
  return outcomes;
}

/** The checkpoints a rewind from `messageKey` undoes: that turn's and every later one's. */
export function checkpointsFrom(
  checkpoints: AssistantCheckpoint[],
  messageKeys: readonly string[],
  messageKey: string,
): AssistantCheckpoint[] {
  const start = messageKeys.indexOf(messageKey);
  if (start < 0) return [];
  const later = new Set(messageKeys.slice(start));
  return checkpoints.filter(
    (checkpoint) => !checkpoint.rewoundAt && later.has(checkpoint.messageKey),
  );
}

/**
 * Whether a change the rewind meant to undo is still in the story. A turn in
 * that state must not be truncated: truncating deletes its checkpoints.
 */
export function rewindLeftChanges(outcomes: ItemOutcome[]): boolean {
  return outcomes.some((o) => o.status === "conflict" || o.status === "failed");
}

export function rewindSummary(outcomes: ItemOutcome[]): string {
  if (outcomes.length === 0) return "There was nothing left to rewind.";
  const restored = outcomes.filter((o) => o.status === "restored").length;
  const kept = outcomes.filter((o) => o.status !== "restored");
  const lines = [
    restored === outcomes.length
      ? `Rewound ${restored} change${restored === 1 ? "" : "s"}.`
      : `Rewound ${restored} of ${outcomes.length} changes.`,
  ];
  for (const { item, status } of kept) {
    lines.push(
      status === "conflict"
        ? `${item.label} was edited since, so it was left as it is.`
        : status === "gone"
          ? `${item.label} no longer exists.`
          : `${item.label} could not be restored.`,
    );
  }
  return lines.join(" ");
}
