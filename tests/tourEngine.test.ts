import { beforeEach, describe, expect, it, vi } from "vitest";
import { TOUR_ANCHORS } from "../src/lib/tour/anchors";
import {
  localTourProgressRepo,
  parseProgress,
  resumeIndex,
  shouldAutoStart,
} from "../src/lib/tour/progress";
import { reduceTour, type TourRun } from "../src/lib/tour/run";
import { startableTour, TOURS } from "../src/lib/tour/tours";
import { isStoryEditorPath } from "../src/lib/tour/editorTour";
import type { Tour } from "../src/lib/tour/types";
import { useTourStore } from "../src/stores/tourStore";

const tour: Tour = {
  id: "dev",
  version: 2,
  steps: [
    { id: "a", title: "A", body: "" },
    { id: "b", title: "B", body: "" },
    { id: "c", title: "C", body: "" },
  ],
};

const running = (index: number, direction: 1 | -1 = 1): TourRun => ({
  tourId: "dev",
  index,
  total: 3,
  paused: false,
  direction,
});

describe("reduceTour", () => {
  it("starts at the requested step, clamped to the tour", () => {
    expect(reduceTour(null, { type: "start", tourId: "dev", total: 3 }).run?.index).toBe(0);
    expect(
      reduceTour(null, { type: "start", tourId: "dev", total: 3, index: 9 }).run?.index,
    ).toBe(2);
    expect(reduceTour(null, { type: "start", tourId: "dev", total: 0 }).run).toBeNull();
  });

  it("moves forward and back, never before the first step", () => {
    expect(reduceTour(running(0), { type: "next" }).run?.index).toBe(1);
    expect(reduceTour(running(1), { type: "back" }).run?.index).toBe(0);
    expect(reduceTour(running(0), { type: "back" }).run?.index).toBe(0);
  });

  it("completes on next from the last step and dismisses on stop", () => {
    expect(reduceTour(running(2), { type: "next" })).toEqual({ run: null, ended: "completed" });
    expect(reduceTour(running(2), { type: "skipStep" })).toEqual({
      run: null,
      ended: "completed",
    });
    expect(reduceTour(running(1), { type: "stop" })).toEqual({ run: null, ended: "dismissed" });
  });

  it("closing the last step counts as finishing", () => {
    expect(reduceTour(running(2), { type: "stop" })).toEqual({ run: null, ended: "completed" });
  });

  it("skips a step in the direction the user was moving", () => {
    expect(reduceTour(running(1), { type: "skipStep" }).run?.index).toBe(2);
    const backed = reduceTour(running(2), { type: "back" }).run!;
    expect(backed).toMatchObject({ index: 1, direction: -1 });
    expect(reduceTour(backed, { type: "skipStep" }).run?.index).toBe(0);
    // Nothing before the first step, so a skipped first step moves forward.
    expect(reduceTour(running(0, -1), { type: "skipStep" }).run?.index).toBe(1);
  });

  it("pauses and resumes without moving", () => {
    const paused = reduceTour(running(1), { type: "pause" }).run!;
    expect(paused).toMatchObject({ index: 1, paused: true });
    expect(reduceTour(paused, { type: "resume" }).run).toMatchObject({ index: 1, paused: false });
  });

  it("moving on from a paused step resumes", () => {
    const paused = { ...running(0), paused: true };
    expect(reduceTour(paused, { type: "next" }).run).toMatchObject({ index: 1, paused: false });
  });

  it("ignores actions when no tour is running", () => {
    expect(reduceTour(null, { type: "next" })).toEqual({ run: null });
    expect(reduceTour(null, { type: "stop" })).toEqual({ run: null });
  });
});

describe("tour progress", () => {
  it("parses only well-formed records", () => {
    expect(parseProgress(null)).toEqual({});
    expect(parseProgress("not json")).toEqual({});
    expect(
      parseProgress(
        JSON.stringify({
          dev: { status: "completed", stepId: null, version: 1 },
          site: { status: "bogus", stepId: "x", version: 1 },
        }),
      ),
    ).toEqual({ dev: { status: "completed", stepId: null, version: 1 } });
  });

  it("saves and resets per user", async () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const repo = localTourProgressRepo("u1", storage);
    await repo.save("dev", { status: "in_progress", stepId: "b", version: 2 });
    expect(await repo.load()).toEqual({
      dev: { status: "in_progress", stepId: "b", version: 2 },
    });
    expect(await localTourProgressRepo("u2", storage).load()).toEqual({});
    await repo.reset("dev");
    expect(await repo.load()).toEqual({});
  });

  it("resumes at the saved step, restarts on a new version or a removed step", () => {
    const rec = (stepId: string | null, version = 2) => ({
      status: "in_progress" as const,
      stepId,
      version,
    });
    expect(resumeIndex(tour, rec("b"))).toBe(1);
    expect(resumeIndex(tour, rec("b", 1))).toBe(0);
    expect(resumeIndex(tour, rec("gone"))).toBe(0);
    expect(resumeIndex(tour, undefined)).toBeNull();
    expect(resumeIndex(tour, { status: "completed", stepId: "c", version: 2 })).toBeNull();
  });

  it("auto-starts only for someone who never finished or skipped it", () => {
    expect(shouldAutoStart(tour, undefined)).toBe(true);
    expect(shouldAutoStart(tour, { status: "in_progress", stepId: "a", version: 2 })).toBe(true);
    expect(shouldAutoStart(tour, { status: "dismissed", stepId: "a", version: 2 })).toBe(false);
    expect(shouldAutoStart(tour, { status: "completed", stepId: "c", version: 3 })).toBe(false);
  });
});

describe("tour definitions", () => {
  it.each(Object.values(TOURS))("$id: anchors are registered, step ids unique", (t) => {
    const anchors = new Set<string>(TOUR_ANCHORS);
    for (const step of t.steps) {
      if (step.anchor) expect(anchors.has(step.anchor)).toBe(true);
    }
    const ids = t.steps.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const step of t.steps) {
      // A screen step replaces the popover, so an anchor on it would never show.
      if (step.screen) expect(step.anchor).toBeUndefined();
    }
  });

  it("every anchor in the list is used by some tour", () => {
    const used = new Set(
      Object.values(TOURS).flatMap((t) => t.steps.map((s) => s.anchor)),
    );
    expect(TOUR_ANCHORS.filter((a) => !used.has(a))).toEqual([]);
  });

  it("only dev builds may start the dev tour by link; the site tour always", () => {
    expect(startableTour("dev", true)?.id).toBe("dev");
    expect(startableTour("dev", false)).toBeNull();
    expect(startableTour("site", false)?.id).toBe("site");
    expect(startableTour("nope", true)).toBeNull();
    expect(startableTour(null, true)).toBeNull();
  });
});

describe("tour store recording", () => {
  const dev = TOURS.dev;
  const recorder = vi.fn();

  beforeEach(() => {
    recorder.mockReset();
    useTourStore.setState({ run: null, recorder });
  });

  it("records each step reached, then the outcome", () => {
    const { dispatch } = useTourStore.getState();
    dispatch({ type: "start", tourId: "dev", total: dev.steps.length });
    dispatch({ type: "next" });
    dispatch({ type: "stop" });
    expect(recorder.mock.calls).toEqual([
      ["dev", { status: "in_progress", stepId: dev.steps[0].id, version: dev.version }],
      ["dev", { status: "in_progress", stepId: dev.steps[1].id, version: dev.version }],
      ["dev", { status: "dismissed", stepId: dev.steps[1].id, version: dev.version }],
    ]);
  });

  it("does not record pausing or resuming", () => {
    const { dispatch } = useTourStore.getState();
    dispatch({ type: "start", tourId: "dev", total: dev.steps.length, paused: true });
    recorder.mockReset();
    dispatch({ type: "resume" });
    dispatch({ type: "pause" });
    expect(recorder).not.toHaveBeenCalled();
  });

  it("records nothing without a signed-in recorder", () => {
    useTourStore.setState({ recorder: null });
    const { dispatch } = useTourStore.getState();
    dispatch({ type: "start", tourId: "dev", total: dev.steps.length });
    dispatch({ type: "stop" });
    expect(recorder).not.toHaveBeenCalled();
    expect(useTourStore.getState().run).toBeNull();
  });
});

describe("editor tour", () => {
  const id = "0b5f3a52-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

  it("runs on a story's editor tab only", () => {
    expect(isStoryEditorPath(`/create/${id}`)).toBe(true);
    expect(isStoryEditorPath(`/create/${id}/`)).toBe(true);
    expect(isStoryEditorPath(`/create/${id}/characters`)).toBe(false);
    expect(isStoryEditorPath("/create")).toBe(false);
    expect(isStoryEditorPath("/user-stories")).toBe(false);
  });

  it("can be started by link", () => {
    expect(startableTour("editor", false)?.id).toBe("editor");
  });
});

describe("tourFlag", () => {
  it("is on in dev and off in builds unless set", async () => {
    const { tourFlag } = await import("../src/lib/tour/flag");
    expect(tourFlag(undefined, true)).toBe(true);
    expect(tourFlag("", false)).toBe(false);
    expect(tourFlag("true", false)).toBe(true);
    expect(tourFlag("false", true)).toBe(false);
  });
});
