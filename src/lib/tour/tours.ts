import { tourEnabled } from "./flag";
import { editorTour } from "./editorTour";
import { siteTour } from "./siteTour";
import { bookClubsTip, peopleTip } from "./tips";
import type { Tour, TourId } from "./types";

// Dev-only: exercises routing, waiting and resume. Start with ?tour=dev.
const devTour: Tour = {
  id: "dev",
  version: 1,
  steps: [
    {
      id: "welcome",
      route: "/",
      title: "Tour engine check",
      body: "A centered step with no spotlight. Next moves on; Esc or ✕ ends the tour.",
    },
    {
      id: "nav-stories",
      route: "/",
      anchor: "nav-stories",
      placement: "bottom",
      title: "A spotlight",
      body: "This step waits for the navbar link, then points at it.",
    },
    {
      id: "stories-page",
      route: "/stories",
      title: "Another page",
      body: "The tour navigated here itself. Reload now and a Resume pill brings you back.",
    },
  ],
};

export const TOURS: Record<TourId, Tour> = {
  dev: devTour,
  site: siteTour,
  editor: editorTour,
  "tip-book-clubs": bookClubsTip,
  "tip-people": peopleTip,
};

export const TIP_IDS = Object.values(TOURS)
  .filter((t) => t.autoStartOn)
  .map((t) => t.id);

/** Tours a ?tour= link may start. The dev tour exists only in dev builds. */
export function startableTour(id: string | null, isDev: boolean): Tour | null {
  if (id === "dev") return isDev ? devTour : null;
  if (id === "site") return siteTour;
  if (id === "editor") return editorTour;
  return null;
}

// With the tour switched off, sign-up lands on the feed as it did before tours.
export const tourUrl = (id: TourId) =>
  tourEnabled ? `/guestbook?tour=${id}` : "/guestbook";
