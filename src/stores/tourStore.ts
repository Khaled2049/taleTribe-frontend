import { create } from "zustand";
import { reduceTour, type TourAction, type TourRun } from "@/lib/tour/run";
import { TOURS } from "@/lib/tour/tours";
import type { TourId, TourRecord } from "@/lib/tour/types";

type Recorder = (tourId: TourId, record: TourRecord) => void;
type Forget = (tourId: TourId) => void;

interface TourState {
  run: TourRun | null;
  /** Set by TourHost for the signed-in user; every transition is saved through it. */
  recorder: Recorder | null;
  setRecorder: (recorder: Recorder | null) => void;
  /** Set by TourHost; clears a member's record so the tour or tip shows again. */
  forget: Forget | null;
  setForget: (forget: Forget | null) => void;
  dispatch: (action: TourAction) => void;
}

export const useTourStore = create<TourState>((set, get) => ({
  run: null,
  recorder: null,
  setRecorder: (recorder) => set({ recorder }),
  forget: null,
  setForget: (forget) => set({ forget }),
  dispatch: (action) => {
    const { run, recorder } = get();
    const next = reduceTour(run, action);
    set({ run: next.run });

    const tourId = next.run?.tourId ?? run?.tourId;
    if (!recorder || !tourId) return;
    const tour = TOURS[tourId];
    if (next.ended) {
      recorder(tourId, {
        status: next.ended,
        stepId: run ? (tour.steps[run.index]?.id ?? null) : null,
        version: tour.version,
      });
    } else if (next.run && next.run.index !== run?.index) {
      recorder(tourId, {
        status: "in_progress",
        stepId: tour.steps[next.run.index]?.id ?? null,
        version: tour.version,
      });
    }
  },
}));
