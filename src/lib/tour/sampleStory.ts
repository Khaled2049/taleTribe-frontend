import { chapterPath } from "@/lib/seoPaths";

type StoryRef = { id: string; title: string };

export type SampleStoryRepo = {
  getPublishedStories(cursor: null): Promise<{ stories: StoryRef[] }>;
  getStoryDetail(id: string): Promise<{
    story: StoryRef;
    chapters: { id: string; order: number }[];
  } | null>;
};

/**
 * The chapter the site tour opens in the reader: the first released chapter of
 * the configured showcase, else of the first story in discovery that has one.
 * Null when there is nothing to read, and the reader steps are skipped.
 */
export async function resolveSampleStory(
  repo: SampleStoryRepo,
  configuredId: string | undefined,
): Promise<string | null> {
  const candidates: string[] = [];
  if (configuredId) candidates.push(configuredId);
  try {
    const page = await repo.getPublishedStories(null);
    candidates.push(...page.stories.slice(0, 5).map((s) => s.id));
  } catch {
    // Discovery is only the fallback; the configured story may still resolve.
  }

  for (const id of new Set(candidates)) {
    const detail = await repo.getStoryDetail(id).catch(() => null);
    if (!detail) continue;
    // The public endpoint returns released chapters only.
    const first = [...detail.chapters].sort((a, b) => a.order - b.order)[0];
    if (!first) continue;
    return chapterPath(detail.story.id, detail.story.title, first.id);
  }
  return null;
}
