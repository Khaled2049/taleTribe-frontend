import type {
  ProposeStoryChangesArgs,
  StoryChange,
  StoryChangeResult,
} from "@novelsync/assistant-contracts";
import {
  StoryDataConflictError,
  type CheckpointItem,
  type Character,
  type Place,
  type PlotEvent,
  type PlotLine,
  type StoryMemoryEntry,
  type StoryWorldbuildingRepo,
  type storyMemoryRepo,
} from "@novelsync/story-data-client";
import { DEFAULT_PLOT_EVENT_VALUES } from "@/types/IPlot";
import { eventLinks } from "./eventChangePreview";

export type StoryChangeKind =
  "character" | "place" | "plot" | "event" | "memory";

/** The slice of the worldbuilding repo an apply needs; narrow so tests can fake it. */
export type StoryChangeRepo = Pick<
  StoryWorldbuildingRepo,
  | "getCharacters"
  | "addCharacter"
  | "updateCharacter"
  | "getPlaces"
  | "addPlace"
  | "updatePlace"
  | "getPlots"
  | "addPlot"
  | "updatePlotMeta"
  | "addEvent"
  | "updateEvent"
>;

export interface ApplyOptions {
  /** Whether the plot save queue holds an edit to this event not yet saved. */
  hasUnsavedEdit?: (eventId: string) => boolean;
  /** Where memory changes are saved; a memory change fails without it. */
  memory?: Pick<typeof storyMemoryRepo, "get" | "save">;
  /** Receives what each saved change wrote, for the turn's checkpoint. */
  record?: (item: CheckpointItem) => void;
}

export type StorySnapshot = {
  characters?: Character[];
  places?: Place[];
  plots?: PlotLine[];
  memory?: StoryMemoryEntry[];
};

export const changeKind = (change: StoryChange): StoryChangeKind =>
  change.operation.split(".")[0] as StoryChangeKind;

export const isCreate = (change: StoryChange): boolean =>
  change.operation.endsWith(".create");

/** The record an update targets, as it stands in `snapshot`, if it exists. */
export function currentTarget(
  change: StoryChange,
  snapshot: StorySnapshot,
): Character | Place | PlotLine | PlotEvent | StoryMemoryEntry | undefined {
  if (isCreate(change)) return undefined;
  switch (changeKind(change)) {
    case "memory":
      return snapshot.memory?.find((x) => x.id === change.entityId);
    case "character":
      return snapshot.characters?.find((x) => x.id === change.entityId);
    case "place":
      return snapshot.places?.find((x) => x.id === change.entityId);
    case "plot":
      return snapshot.plots?.find((x) => x.id === change.entityId);
    case "event":
      return snapshot.plots
        ?.find((x) => x.id === change.plotLineId)
        ?.events.find((x) => x.id === change.entityId);
  }
}

/**
 * Whether an update still targets the revision it was drafted against.
 * `undefined` means the snapshot has not loaded, which is not the same as stale.
 */
export function isStale(
  change: StoryChange,
  snapshot: StorySnapshot,
): boolean | undefined {
  if (isCreate(change)) return false;
  const kind = changeKind(change);
  const loaded =
    kind === "character"
      ? snapshot.characters
      : kind === "place"
        ? snapshot.places
        : kind === "memory"
          ? snapshot.memory
          : snapshot.plots;
  if (!loaded) return undefined;
  const target = currentTarget(change, snapshot);
  if (!target) return true;
  const base = change.baseRevision ?? 0;
  // A cached copy older than the draft is behind, not stale; it will refetch.
  if ((target.revision ?? 0) < base) return undefined;
  return target.revision !== base;
}

class StaleChange extends Error {}

type Saved = { id: string; revision?: number };

type Recorded = Pick<CheckpointItem, "kind" | "plotLineId">;

/** Create the row, or update the target if it is still at its drafted revision. */
async function save<T extends { id: string; name: string; revision?: number }>(
  change: StoryChange,
  rows: T[],
  create: (name: string) => Promise<Saved>,
  update: (current: T) => Promise<Saved>,
  recorded: Recorded,
  record: ApplyOptions["record"],
): Promise<string> {
  if (isCreate(change)) {
    const name = change.fields.name ?? change.label;
    // The agent refuses to draft a create under a taken name, so a match here
    // is this create landing earlier (a reload before its acknowledgement).
    const wanted = name.trim().toLowerCase();
    const existing = rows.find(
      (row) => row.name.trim().toLowerCase() === wanted,
    );
    if (existing) return existing.id;
    const created = await create(name);
    if (created.revision)
      record?.({
        ...recorded,
        op: "create",
        entityId: created.id,
        label: name,
        before: null,
        afterRevision: created.revision,
      });
    return created.id;
  }
  const current = rows.find((row) => row.id === change.entityId);
  if (!current || current.revision !== change.baseRevision) {
    throw new StaleChange();
  }
  const updated = await update(current);
  if (updated.revision)
    record?.({
      ...recorded,
      op: "update",
      entityId: current.id,
      label: current.name,
      before: { ...current } as Record<string, unknown>,
      afterRevision: updated.revision,
    });
  return updated.id;
}

// Memory is one document: re-read it, check the entry's own revision, then
// write the whole list back under the document's revision.
async function applyMemory(
  storyId: string,
  change: StoryChange,
  options: ApplyOptions,
): Promise<string> {
  if (!options.memory) throw new Error("no memory repository");
  const current = await options.memory.get(storyId);
  const { text, section } = change.fields;
  let entries: StoryMemoryEntry[];
  let id: string;
  let before: StoryMemoryEntry | null = null;
  if (isCreate(change)) {
    const wanted = (text ?? "").trim().toLowerCase();
    // A match is this create landing earlier (a reload before its acknowledgement).
    const existing = current.entries.find(
      (entry) => entry.text.trim().toLowerCase() === wanted,
    );
    if (existing) return existing.id;
    id = crypto.randomUUID();
    entries = [
      ...current.entries,
      {
        id,
        section: section ?? "notes",
        text: (text ?? "").trim(),
        origin: "assistant",
      },
    ];
  } else {
    const target = current.entries.find(
      (entry) => entry.id === change.entityId,
    );
    if (!target || target.revision !== change.baseRevision)
      throw new StaleChange();
    id = target.id;
    before = target;
    entries = current.entries.map((entry) =>
      entry.id === id
        ? {
            ...entry,
            text: text?.trim() ?? entry.text,
            section: section ?? entry.section,
          }
        : entry,
    );
  }
  const saved = await options.memory.save(storyId, current.revision, entries);
  const entry = saved.entries.find((candidate) => candidate.id === id);
  if (entry?.revision)
    options.record?.({
      kind: "memory",
      op: before ? "update" : "create",
      entityId: id,
      label: entry.text.slice(0, 80),
      before: before ? { ...before } : null,
      afterRevision: entry.revision,
    });
  return id;
}

// story-data replaces the whole record on update, so every update starts from
// a fresh read and overlays only the proposed fields. Sending the fields alone
// would blank the rest, relationships included.
async function applyOne(
  storyId: string,
  change: StoryChange,
  repo: StoryChangeRepo,
  options: ApplyOptions,
): Promise<string> {
  const fields = change.fields;
  switch (changeKind(change)) {
    case "memory":
      return applyMemory(storyId, change, options);
    case "character":
      return save(
        change,
        await repo.getCharacters(storyId),
        (name) =>
          repo.addCharacter(storyId, {
            ...fields,
            name,
            relationships: [],
            userId: "",
          } as Omit<Character, "id" | "revision">),
        (current) => repo.updateCharacter(storyId, { ...current, ...fields }),
        { kind: "character" },
        options.record,
      );
    case "place":
      return save(
        change,
        await repo.getPlaces(storyId),
        (name) =>
          repo.addPlace(storyId, { ...fields, name, userId: "" } as Omit<
            Place,
            "id" | "revision"
          >),
        (current) => repo.updatePlace(storyId, { ...current, ...fields }),
        { kind: "place" },
        options.record,
      );
    case "plot":
      return save(
        change,
        await repo.getPlots(storyId),
        (name) => repo.addPlot(storyId, name, fields.description ?? ""),
        (current) =>
          repo.updatePlotMeta(storyId, {
            ...current,
            name: fields.name ?? current.name,
            description: fields.description ?? current.description,
          }),
        { kind: "plot" },
        options.record,
      );
    case "event": {
      // The writer's queued edit would 409 behind this save, or this one would
      // overwrite it; theirs wins and the suggestion reports stale.
      if (change.entityId && options.hasUnsavedEdit?.(change.entityId)) {
        throw new StaleChange();
      }
      const plots = await repo.getPlots(storyId);
      const line = plots.find((x) => x.id === change.plotLineId);
      if (!line) throw new StaleChange();
      // The chapter is a name as drafted; the bound id is saved.
      const { chapter: _chapter, ...eventFields } = fields;
      return save(
        change,
        line.events,
        (name) =>
          repo.addEvent(storyId, line.id, {
            ...DEFAULT_PLOT_EVENT_VALUES,
            content: "",
            orderIndex: line.events.length,
            ...eventFields,
            ...eventLinks(change),
            name,
          }),
        (current) =>
          repo.updateEvent(storyId, line.id, {
            ...current,
            ...eventFields,
            ...eventLinks(change),
          }),
        { kind: "event", plotLineId: line.id },
        options.record,
      );
    }
  }
}

/**
 * Apply an approved proposal, one request per change.
 *
 * There is no batch endpoint, so this is not atomic: it stops at the first
 * change that does not save and reports the rest as skipped, so the writer and
 * the assistant both see exactly what landed.
 */
export async function applyStoryChanges(
  storyId: string,
  proposal: ProposeStoryChangesArgs,
  repo: StoryChangeRepo,
  options: ApplyOptions = {},
): Promise<StoryChangeResult[]> {
  const results: StoryChangeResult[] = [];
  let halted = false;
  for (const [index, change] of proposal.changes.entries()) {
    if (halted) {
      results.push({ index, status: "skipped" });
      continue;
    }
    try {
      const entityId = await applyOne(storyId, change, repo, options);
      results.push({ index, status: "applied", entityId });
    } catch (error) {
      halted = true;
      const stale =
        error instanceof StaleChange || error instanceof StoryDataConflictError;
      results.push({ index, status: stale ? "stale" : "failed" });
    }
  }
  return results;
}

export const allApplied = (results: StoryChangeResult[]): boolean =>
  results.every((result) => result.status === "applied");
