import { describe, expect, it } from "vitest";
import { storyMetadataChanged } from "@/lib/readerUpdate";

describe("storyMetadataChanged", () => {
  const story = { title: "Tide", description: "", tags: ["sea", "loss"] };

  it("treats an unset field and an empty one as the same", () => {
    expect(
      storyMetadataChanged(story, {
        title: "Tide",
        description: "",
        category: "",
        tags: ["sea", "loss"],
      }),
    ).toBe(false);
  });

  it("notices a changed field or tag list", () => {
    expect(storyMetadataChanged(story, { title: "Tides" })).toBe(true);
    expect(storyMetadataChanged(story, { tags: ["sea"] })).toBe(true);
    expect(storyMetadataChanged(story, { category: "fantasy" })).toBe(true);
  });
});
