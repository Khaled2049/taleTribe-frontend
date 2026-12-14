import type { TourId, TourStatus } from "./types";

export type TourRun = {
  tourId: TourId;
  index: number;
  total: number;
  /** Paused = the user wandered off or reloaded; the "Resume tour" pill shows. */
  paused: boolean;
  /** The way the user last moved, so a skipped step is skipped in that direction. */
  direction: 1 | -1;
};

export type TourAction =
  | {
      type: "start";
      tourId: TourId;
      total: number;
      index?: number;
      paused?: boolean;
    }
  | { type: "next" }
  | { type: "back" }
  | { type: "skipStep" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "stop" };

export type TourTransition = {
  run: TourRun | null;
  /** Set when the run ended and the outcome should be recorded. */
  ended?: TourStatus;
};

const forward = (run: TourRun): TourTransition =>
  run.index + 1 >= run.total
    ? { run: null, ended: "completed" }
    : { run: { ...run, index: run.index + 1, paused: false, direction: 1 } };

export function reduceTour(
  run: TourRun | null,
  action: TourAction,
): TourTransition {
  if (action.type === "start") {
    if (action.total <= 0) return { run: null };
    const index = Math.min(Math.max(action.index ?? 0, 0), action.total - 1);
    return {
      run: {
        tourId: action.tourId,
        index,
        total: action.total,
        paused: action.paused ?? false,
        direction: 1,
      },
    };
  }
  if (!run) return { run: null };

  switch (action.type) {
    case "next":
      return forward(run);
    case "skipStep":
      // Going back onto a skipped first step has nowhere further back to go.
      return run.direction === -1 && run.index > 0
        ? { run: { ...run, index: run.index - 1 } }
        : forward(run);
    case "back":
      return {
        run: {
          ...run,
          index: Math.max(run.index - 1, 0),
          paused: false,
          direction: -1,
        },
      };
    case "pause":
      return { run: run.paused ? run : { ...run, paused: true } };
    case "resume":
      return { run: run.paused ? { ...run, paused: false } : run };
    case "stop":
      // Closing the last step is finishing, not skipping.
      return {
        run: null,
        ended: run.index === run.total - 1 ? "completed" : "dismissed",
      };
  }
}
