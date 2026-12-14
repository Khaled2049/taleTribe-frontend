import { lazy } from "react";
import { publicStoryRepo } from "@novelsync/story-data-client";
import { resolveSampleStory } from "./sampleStory";
import type { Tour, TourContext } from "./types";

const SAMPLE_READER = "sampleReaderPath";

async function sampleReader(ctx: TourContext) {
  if (!(SAMPLE_READER in ctx.values)) {
    const found = await resolveSampleStory(
      publicStoryRepo,
      import.meta.env.VITE_TOUR_SAMPLE_STORY_ID || undefined,
    );
    // Empty string = looked and found nothing, so later steps don't ask again.
    ctx.setValue(SAMPLE_READER, found ?? "");
  }
  return ctx.values[SAMPLE_READER] || null;
}

// Lazy: tour definitions load with the layout shell, framer-motion should not.
const WelcomeIntro = lazy(() => import("@/components/tour/WelcomeIntro"));

const onReader = (pathname: string) =>
  /^\/story\/[^/]+\/read(\/|$)/.test(pathname);

export const siteTour: Tour = {
  id: "site",
  version: 1,
  steps: [
    {
      id: "welcome",
      screen: WelcomeIntro,
      title: "Welcome to TheTaleTribe",
      body: "",
    },
    {
      id: "guestbook",
      route: "/guestbook",
      anchor: "guestbook-tabs",
      placement: "bottom",
      title: "Your guestbook",
      body: "Your home on TheTaleTribe. Your wall shows notes from you and the writers you follow; People is where you find more of them.",
    },
    {
      id: "guestbook-composer",
      route: "/guestbook",
      anchor: "guestbook-composer",
      placement: "bottom",
      title: "Leave a note",
      body: "Post to your wall: a thought, a story you loved, or a recommendation. You choose who can sign your guestbook.",
    },
    {
      id: "guestbook-new-members",
      route: "/guestbook",
      anchor: "guestbook-new-members",
      placement: "left",
      optional: true,
      waitMs: 2500,
      title: "Say hello",
      body: "New members show up here. Follow a writer to see their posts on your wall.",
    },
    {
      id: "stories-search",
      route: "/stories",
      anchor: "stories-search",
      placement: "bottom",
      title: "Find something to read",
      body: "Search by title or author, or browse by genre. Every story here is free to read.",
    },
    {
      id: "reader",
      route: sampleReader,
      matches: onReader,
      anchor: "reader-title",
      placement: "bottom",
      title: "The reader",
      body: "Double-click a word for its definition, or select text to save a private highlight. Your place is saved as you read.",
    },
    {
      id: "reader-comments",
      route: sampleReader,
      matches: onReader,
      anchor: "reader-paragraph-comment",
      placement: "left",
      optional: true,
      waitMs: 2500,
      title: "Talk about a paragraph",
      body: "Readers can comment on a single paragraph. Tap a bubble to read the thread or add to it.",
    },
    {
      id: "reader-settings",
      route: sampleReader,
      matches: onReader,
      anchor: "reader-settings",
      placement: "bottom",
      title: "Make it yours",
      body: "Font, size, spacing and theme. The reader remembers your choices.",
    },
    {
      id: "competitions",
      route: "/competitions",
      anchor: "competitions-ledger",
      placement: "bottom",
      title: "Competitions",
      body: "Themed writing contests. Enter a story before the deadline, then readers vote for the winners.",
    },
    {
      id: "competitions-how",
      route: "/competitions",
      anchor: "competitions-how",
      placement: "bottom",
      optional: true,
      waitMs: 2500,
      title: "How they work",
      body: "Phases, prizes and voting are explained here whenever you need them.",
    },
    {
      id: "editor-invite",
      route: "/competitions",
      title: "Last stop: your own story",
      body: "Start a story from My Stories. The first time you open the editor, it offers its own short tour.",
      nextLabel: "Open My Stories",
      onNext: (ctx) => ctx.navigate("/user-stories"),
    },
  ],
};
