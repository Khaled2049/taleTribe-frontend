import { Compass, Newspaper, Trophy, Users } from "lucide-react";
import { prefetchStoriesPage } from "@/routes/Story/prefetchStories";
import type { TourAnchorId } from "@/lib/tour/anchors";

export const sections: readonly {
  to: string;
  label: string;
  icon: typeof Compass;
  prefetch?: () => void;
  tour?: TourAnchorId;
}[] = [
  { to: "/guestbook", label: "Feed", icon: Newspaper },
  {
    to: "/stories",
    label: "Stories",
    icon: Compass,
    tour: "nav-stories",
    prefetch: () => void prefetchStoriesPage(),
  },
  { to: "/competitions", label: "Competitions", icon: Trophy },
  { to: "/book-clubs", label: "Book Clubs", icon: Users },
];

export function matchesSection(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(`${to}/`);
}
