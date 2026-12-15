import { describe, expect, it } from "vitest";
import {
  progressStorageKey,
  syncedTourProgressRepo,
  type TourRemote,
} from "../src/lib/tour/progress";
import { TIP_IDS, TOURS } from "../src/lib/tour/tours";
import type { TourId, TourRecord } from "../src/lib/tour/types";

const done: TourRecord = { status: "completed", stepId: "done", version: 1 };
const halfway: TourRecord = { status: "in_progress", stepId: "reader", version: 1 };

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

function fakeRemote(rows: Partial<Record<TourId, TourRecord>> = {}, { down = false } = {}) {
  const server = new Map(Object.entries(rows) as [TourId, TourRecord][]);
  const calls: string[] = [];
  const remote: TourRemote = {
    list: async () => {
      if (down) throw new Error("offline");
      return [...server].map(([tourId, r]) => ({
        tourId,
        ...r,
        updatedAt: "2026-12-13T00:00:00Z",
      }));
    },
    put: async (tourId, record) => {
      calls.push(`put ${tourId} ${record.stepId}`);
      server.set(tourId, record);
    },
    remove: async (tourId) => {
      calls.push(`delete ${tourId}`);
      server.delete(tourId);
    },
  };
  return { remote, server, calls };
}

describe("syncedTourProgressRepo", () => {
  it("prefers the server, keeps only record fields, and refreshes the cache", async () => {
    const storage = memoryStorage({
      [progressStorageKey("u1")]: JSON.stringify({ site: halfway }),
    });
    const { remote } = fakeRemote({ site: done });
    const repo = syncedTourProgressRepo("u1", remote, storage);
    expect(await repo.load()).toEqual({ site: done });
    expect(JSON.parse(storage.data.get(progressStorageKey("u1"))!)).toEqual({ site: done });
  });

  it("sends up progress the server has never seen", async () => {
    const storage = memoryStorage({
      [progressStorageKey("u1")]: JSON.stringify({ editor: done }),
    });
    const { remote, server } = fakeRemote({ site: halfway });
    const repo = syncedTourProgressRepo("u1", remote, storage);
    expect(await repo.load()).toEqual({ site: halfway, editor: done });
    await repo.settled();
    expect(server.get("editor")).toEqual(done);
  });

  it("falls back to the cache when the server can't be reached", async () => {
    const storage = memoryStorage({
      [progressStorageKey("u1")]: JSON.stringify({ site: halfway }),
    });
    const repo = syncedTourProgressRepo("u1", fakeRemote({}, { down: true }).remote, storage);
    expect(await repo.load()).toEqual({ site: halfway });
  });

  it("saves locally at once and sends each tour's writes in order", async () => {
    const storage = memoryStorage();
    const { remote, calls } = fakeRemote();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow: TourRemote = {
      ...remote,
      put: async (tourId, record) => {
        if (record.stepId === "a") await gate;
        await remote.put(tourId, record);
      },
    };
    const repo = syncedTourProgressRepo("u1", slow, storage);
    await repo.save("site", { ...halfway, stepId: "a" });
    await repo.save("site", { ...halfway, stepId: "b" });
    expect(JSON.parse(storage.data.get(progressStorageKey("u1"))!).site.stepId).toBe("b");
    release();
    await repo.settled();
    expect(calls).toEqual(["put site a", "put site b"]);
  });

  it("keeps going after a failed write and resets on both sides", async () => {
    const storage = memoryStorage();
    const { remote, calls, server } = fakeRemote();
    let fail = true;
    const flaky: TourRemote = {
      ...remote,
      put: async (tourId, record) => {
        if (fail) {
          fail = false;
          throw new Error("503");
        }
        await remote.put(tourId, record);
      },
    };
    const repo = syncedTourProgressRepo("u1", flaky, storage);
    await repo.save("site", halfway);
    await repo.save("site", done);
    await repo.reset("site");
    await repo.settled();
    expect(calls).toEqual(["put site done", "delete site"]);
    expect(server.has("site")).toBe(false);
    expect(JSON.parse(storage.data.get(progressStorageKey("u1"))!)).toEqual({});
  });
});

describe("page tips", () => {
  it("are single steps that start on their own page only", () => {
    expect(TIP_IDS.sort()).toEqual(["tip-book-clubs", "tip-people"]);
    for (const id of TIP_IDS) {
      const tip = TOURS[id];
      expect(tip.steps).toHaveLength(1);
      const route = tip.steps[0].route as string;
      expect(tip.autoStartOn?.(route)).toBe(true);
      expect(tip.autoStartOn?.("/")).toBe(false);
    }
    expect(TOURS.site.autoStartOn).toBeUndefined();
  });
});
