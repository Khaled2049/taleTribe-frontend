import { Compass, Newspaper, Trophy, Users } from "lucide-react";
import { prefetchStoriesPage } from "@/routes/Story/prefetchStories";

export const sections = [
  { to: "/guestbook", label: "Feed", icon: Newspaper },
  {
    to: "/stories",
    label: "Stories",
    icon: Compass,
    prefetch: () => void prefetchStoriesPage(),
  },
  { to: "/competitions", label: "Competitions", icon: Trophy },
  { to: "/book-clubs", label: "Book Clubs", icon: Users },
];

export function matchesSection(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(`${to}/`);
}
