import type { ComponentType } from "react";
import type { TourAnchorId } from "./anchors";

export type TourId = "dev" | "site" | "editor" | "tip-book-clubs" | "tip-people";

export type TourContext = {
  uid: string;
  navigate: (to: string) => void;
  /** Values gathered along the way, e.g. a sample story id. */
  values: Record<string, string>;
  setValue: (key: string, value: string) => void;
};

/** A step that takes over the whole screen instead of a popover. */
export type TourScreenProps = {
  onNext: () => void;
  onSkip: () => void;
};

export type TourStep = {
  id: string;
  /**
   * Navigate here before showing the step. May be async; null means the step
   * has nothing to show (e.g. no published story to read) and is skipped.
   */
  route?:
    | string
    | ((ctx: TourContext) => string | null | Promise<string | null>);
  /** Whether the user is still on this step's page; defaults to an exact path match. */
  matches?: (pathname: string) => boolean;
  /** Absent = a centered step with no spotlight. */
  anchor?: TourAnchorId;
  /** How long to wait for the anchor; shorter for optional steps. */
  waitMs?: number;
  title: string;
  body: string;
  placement?: "top" | "bottom" | "left" | "right";
  media?: ComponentType;
  screen?: ComponentType<TourScreenProps>;
  nextLabel?: string;
  /** Runs when Next is pressed, before the tour moves on or finishes. */
  onNext?: (ctx: TourContext) => void;
  beforeShow?: (ctx: TourContext) => Promise<void>;
  /** Skip silently when the anchor never appears, instead of centering. */
  optional?: boolean;
};

export type Tour = {
  id: TourId;
  /** Bump when steps change enough that an unfinished run should restart. */
  version: number;
  /** A one-off page tip: starts itself the first time this matches the page. */
  autoStartOn?: (pathname: string) => boolean;
  steps: TourStep[];
};

export type TourStatus = "in_progress" | "completed" | "dismissed";

export type TourRecord = {
  status: TourStatus;
  stepId: string | null;
  version: number;
};

export type TourProgress = Partial<Record<TourId, TourRecord>>;
