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
    write: (chapter: Chapter, html: string) => Promise<void>;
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

async function rewindMemory(
  storyId: string,
  item: CheckpointItem,
  deps: RewindDeps,
) {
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
  await deps.memory.save(storyId, doc.revision, entries);
}

async function rewindChapter(item: CheckpointItem, deps: RewindDeps) {
  const html = String(item.before?.html ?? "");
  const open = await deps.chapters.restoreOpen(
    item.entityId,
    html,
    item.afterRevision,
  );
  if (open !== "not_open") {
    if (open !== "restored") throw new Outcome(open);
    return;
  }
  const chapter = await deps.chapters.read(item.entityId);
  if (!chapter) throw new Outcome("gone");
  if (chapter.revision !== item.afterRevision) throw new Outcome("conflict");
  await deps.chapters.write(chapter, html);
}

async function rewindItem(
  storyId: string,
  item: CheckpointItem,
  deps: RewindDeps,
): Promise<void> {
  const { world } = deps;
  const create = item.op === "create";
  switch (item.kind) {
    case "chapter":
      return rewindChapter(item, deps);
    case "memory":
      return rewindMemory(storyId, item, deps);
    case "character": {
      const current = untouched(await world.getCharacters(storyId), item);
      if (create)
        return world.deleteCharacter(storyId, current.id, current.revision);
      await world.updateCharacter(storyId, {
        ...(item.before as unknown as Character),
        revision: current.revision,
      });
      return;
    }
    case "place": {
      const current = untouched(await world.getPlaces(storyId), item);
      if (create)
        return world.deletePlace(storyId, current.id, current.revision);
      await world.updatePlace(storyId, {
        ...(item.before as unknown as Place),
        revision: current.revision,
      });
      return;
    }
    case "plot": {
      const current = untouched(await world.getPlots(storyId), item);
      if (create) {
        // Deleting the line would take events the writer added since with it.
        if (current.events.length > 0) throw new Outcome("conflict");
        return world.deletePlot(storyId, current.id, current.revision);
      }
      const before = item.before as unknown as PlotLine;
      await world.updatePlotMeta(storyId, {
        ...current,
        name: before.name,
        description: before.description,
      });
      return;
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
      await world.updateEvent(storyId, line.id, {
        ...(item.before as unknown as PlotEvent),
        revision: current.revision,
      });
      return;
    }
  }
}

/**
 * Undo checkpoints newest first, each item newest first. A record changed
 * since the turn wrote it is reported as a conflict and left alone.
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
  const ordered = [...checkpoints]
    .filter((checkpoint) => !checkpoint.rewoundAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const checkpoint of ordered) {
    const results: RewindResult[] = [];
    for (let index = checkpoint.items.length - 1; index >= 0; index -= 1) {
      const item = checkpoint.items[index];
      let status: RewindStatus = "restored";
      try {
        await rewindItem(storyId, item, deps);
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
