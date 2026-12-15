import type { Tour, TourId, TourProgress, TourRecord } from "./types";

export interface TourProgressRepo {
  load(): Promise<TourProgress>;
  save(tourId: TourId, record: TourRecord): Promise<void>;
  reset(tourId: TourId): Promise<void>;
}

const STATUSES = new Set(["in_progress", "completed", "dismissed"]);

function isRecord(value: unknown): value is TourRecord {
  if (!value || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.status === "string" &&
    STATUSES.has(r.status) &&
    (r.stepId === null || typeof r.stepId === "string") &&
    typeof r.version === "number"
  );
}

/** Keeps only well-formed records, from storage or the server. */
export function progressFrom(value: unknown): TourProgress {
  if (!value || typeof value !== "object") return {};
  const out: TourProgress = {};
  for (const [id, record] of Object.entries(value)) {
    if (isRecord(record)) {
      out[id as TourId] = {
        status: record.status,
        stepId: record.stepId,
        version: record.version,
      };
    }
  }
  return out;
}

export function parseProgress(raw: string | null): TourProgress {
  if (!raw) return {};
  try {
    return progressFrom(JSON.parse(raw));
  } catch {
    return {};
  }
}

export const progressStorageKey = (uid: string) => `tt.tour.${uid}`;

export function localTourProgressRepo(
  uid: string,
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
): TourProgressRepo {
  const key = progressStorageKey(uid);
  const read = () => parseProgress(storage.getItem(key));
  const write = (progress: TourProgress) =>
    storage.setItem(key, JSON.stringify(progress));
  return {
    load: async () => read(),
    save: async (tourId, record) => write({ ...read(), [tourId]: record }),
    reset: async (tourId) => {
      const next = read();
      delete next[tourId];
      write(next);
    },
  };
}

/** story-data's copy of the progress; see `storyDataTours.ts`. */
export interface TourRemote {
  list(): Promise<(TourRecord & { tourId: string })[]>;
  put(tourId: TourId, record: TourRecord): Promise<void>;
  remove(tourId: TourId): Promise<void>;
}

/**
 * Progress kept in story-data so it follows the account, with localStorage as
 * a cache: the tour decides from it at once, and it stands in when the server
 * can't be reached. Writes to one tour are sent in order, so a slow request
 * never lands after a newer one.
 */
export function syncedTourProgressRepo(
  uid: string,
  remote: TourRemote,
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
): TourProgressRepo & { settled(): Promise<void> } {
  const local = localTourProgressRepo(uid, storage);
  const key = progressStorageKey(uid);
  const queues = new Map<TourId, Promise<void>>();
  const enqueue = (tourId: TourId, send: () => Promise<void>) => {
    const next = (queues.get(tourId) ?? Promise.resolve())
      .then(send)
      .catch(() => undefined);
    queues.set(tourId, next);
  };

  return {
    async load() {
      const cached = await local.load();
      let server: TourProgress;
      try {
        const rows = await remote.list();
        server = progressFrom(
          Object.fromEntries(rows.map((r) => [r.tourId, r])),
        );
      } catch {
        return cached;
      }
      // Progress made only on this device (signed in before the server copy
      // existed, or offline) is sent up; otherwise the server wins.
      for (const [id, record] of Object.entries(cached)) {
        const tourId = id as TourId;
        if (record && !server[tourId])
          enqueue(tourId, () => remote.put(tourId, record));
      }
      const merged = { ...cached, ...server };
      storage.setItem(key, JSON.stringify(merged));
      return merged;
    },
    async save(tourId, record) {
      await local.save(tourId, record);
      enqueue(tourId, () => remote.put(tourId, record));
    },
    async reset(tourId) {
      await local.reset(tourId);
      enqueue(tourId, () => remote.remove(tourId));
    },
    async settled() {
      await Promise.all(queues.values());
    },
  };
}

/**
 * Where to pick up an unfinished run: the saved step, or the start when the
 * tour's version moved on or the step no longer exists. Null = nothing to resume.
 */
export function resumeIndex(
  tour: Tour,
  record: TourRecord | undefined,
): number | null {
  if (!record || record.status !== "in_progress") return null;
  if (record.version !== tour.version) return 0;
  const index = tour.steps.findIndex((s) => s.id === record.stepId);
  return index === -1 ? 0 : index;
}

/** A tour starts on its own only for someone who has never seen it. */
export function shouldAutoStart(
  tour: Tour,
  record: TourRecord | undefined,
): boolean {
  return record === undefined || resumeIndex(tour, record) !== null;
}
