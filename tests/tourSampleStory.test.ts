import { describe, expect, it } from "vitest";
import { resolveSampleStory, type SampleStoryRepo } from "../src/lib/tour/sampleStory";

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";

function repo(
  stories: Record<string, { title: string; chapters: { id: string; order: number }[] }>,
  discovery: string[],
  { discoveryFails = false } = {},
): SampleStoryRepo {
  return {
    getPublishedStories: async () => {
      if (discoveryFails) throw new Error("down");
      return { stories: discovery.map((id) => ({ id, title: stories[id]?.title ?? "" })) };
    },
    getStoryDetail: async (id) => {
      const s = stories[id];
      return s ? { story: { id, title: s.title }, chapters: s.chapters } : null;
    },
  };
}

describe("resolveSampleStory", () => {
  const twoStories = {
    [UUID_A]: { title: "The Long Crossing", chapters: [{ id: "c2", order: 2 }, { id: "c1", order: 1 }] },
    [UUID_B]: { title: "Second", chapters: [{ id: "b1", order: 0 }] },
  };

  it("prefers the configured story and opens its first released chapter", async () => {
    expect(await resolveSampleStory(repo(twoStories, [UUID_B]), UUID_A)).toBe(
      `/story/the-long-crossing-${UUID_A}/read/c1`,
    );
  });

  it("falls back to discovery when the configured story is missing", async () => {
    const found = await resolveSampleStory(repo(twoStories, [UUID_B]), "gone");
    expect(found).toBe(`/story/second-${UUID_B}/read/b1`);
  });

  it("skips stories with no released chapter", async () => {
    const stories = { ...twoStories, [UUID_A]: { title: "Empty", chapters: [] } };
    const found = await resolveSampleStory(repo(stories, [UUID_A, UUID_B]), undefined);
    expect(found).toBe(`/story/second-${UUID_B}/read/b1`);
  });

  it("still uses the configured story when discovery is down", async () => {
    const found = await resolveSampleStory(
      repo(twoStories, [], { discoveryFails: true }),
      UUID_A,
    );
    expect(found).toContain("/read/c1");
  });

  it("returns null when there is nothing to read", async () => {
    expect(await resolveSampleStory(repo({}, []), undefined)).toBeNull();
  });
});
