import type { Tour } from "./types";

// One-step tips for pages the site tour skips. Each shows once per member.
export const bookClubsTip: Tour = {
  id: "tip-book-clubs",
  version: 1,
  autoStartOn: (pathname) => pathname === "/book-clubs",
  steps: [
    {
      id: "start-a-club",
      route: "/book-clubs",
      anchor: "book-clubs-start",
      placement: "bottom",
      title: "Book clubs",
      body: "Reading circles with their own live chat. Join one below, or start your own around a story you love.",
      nextLabel: "Got it",
    },
  ],
};

export const peopleTip: Tour = {
  id: "tip-people",
  version: 1,
  autoStartOn: (pathname) => pathname === "/guestbook/people",
  steps: [
    {
      id: "search",
      route: "/guestbook/people",
      anchor: "people-search",
      placement: "bottom",
      title: "Find your people",
      body: "Search for members by name or by a story they wrote. Follow someone to see their posts on your wall.",
      nextLabel: "Got it",
    },
  ],
};
