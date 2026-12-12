import type { IGuestbookEntry } from "@novelsync/story-data-client";
export const postTypes = {
  note: ["Note", "What’s on your mind?"],
  recommendation: ["Recommendation", "Who would enjoy this story, and why?"],
  writing: ["Writing update", "What are you working on?"],
  reading: ["Currently reading", "What keeps you turning the pages?"],
  milestone: ["Milestone", "What did you finish or begin?"],
  behind: ["Behind the story", "What inspired a scene or character?"],
  feedback: ["Feedback request", "What would you like readers to look for?"],
  excerpt: ["Sneak peek", "Paste only the lines you want to share."],
  list: ["Reading list", "What connects these stories?"],
  club: ["Book club", "Why should readers join this club?"],
};
export const labels: Record<NonNullable<IGuestbookEntry["kind"]>, string> = {
  ...(Object.fromEntries(
    Object.entries(postTypes).map(([k, v]) => [k, v[0]]),
  ) as Record<keyof typeof postTypes, string>),
  question: "Question",
  appreciation: "Appreciation",
  review: "Review",
};
export const stamps = { quill: "✒", moon: "☾", leaf: "❧" };
export type Extras = NonNullable<IGuestbookEntry["discovery"]>;
export function ready(entry: Partial<IGuestbookEntry>) {
  switch (entry.kind) {
    case "recommendation":
      return !!entry.story;
    case "list":
      return (entry.discovery?.books?.length ?? 0) >= 2;
    case "club":
      return !!entry.discovery?.club;
    default:
      return true;
  }
}
