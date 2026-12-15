// Every element a tour points at carries data-tour="<id>". Removing one of
// these attributes breaks a tour step, so ids are listed here, not inlined.
// KEEP IN SYNC: the reader-ui ids are literal strings in packages/reader-ui,
// which cannot import the app.
export const TOUR_ANCHORS = [
  "nav-stories",
  "guestbook-tabs",
  "guestbook-composer",
  "guestbook-new-members",
  // packages/reader-ui
  "stories-search",
  "reader-title",
  "reader-paragraph-comment",
  "reader-settings",
  "competitions-ledger",
  "competitions-how",
  "editor-canvas",
  "workspace-nav",
  "assistant",
  "editor-publish",
  "book-clubs-start",
  "people-search",
] as const;

export type TourAnchorId = (typeof TOUR_ANCHORS)[number];

export const tourAnchor = (id: TourAnchorId) => ({ "data-tour": id });

export const anchorSelector = (id: TourAnchorId) => `[data-tour="${id}"]`;
