import { editTarget } from "@/components/story/inline/editTarget";
import { describe, it, expect, vi } from "vitest";
import type {
  AssistantEvent,
  StoryChange,
} from "@novelsync/assistant-contracts";
import {
  draftPrompt,
  readDrafts,
  validateDrafts,
} from "@/components/story/inline/drafts";
import {
  applyStoryChanges,
  type StoryChangeRepo,
} from "@/components/chat/storyChangeApply";

const person = (name: string): StoryChange => ({
  operation: "character.create",
  label: name,
  fields: { name },
});
const line: StoryChange = {
  operation: "plot.create",
  label: "Crossing",
  fields: { name: "Crossing" },
};
const beat: StoryChange = {
  operation: "event.create",
  label: "Rescue",
  plotLineId: "new-plot:0",
  fields: { name: "Rescue", chapter: "1" },
  boundChapter: { id: "ch-1", label: "1 · Docks" },
};

describe("inline creation", () => {
  it("accepts a new line with chapter events but refuses updates, mixed entries and existing lines", () => {
    expect(validateDrafts("plot", [line, beat])).toEqual([line, beat]);
    expect(() =>
      validateDrafts("plot", [line, { ...beat, plotLineId: "existing" }]),
    ).toThrow();
    expect(() => validateDrafts("character", [person("Kit"), line])).toThrow();
    expect(() =>
      validateDrafts("place", [
        {
          ...person("Kit"),
          operation: "place.update",
          entityId: "place",
          baseRevision: 1,
        },
      ]),
    ).toThrow();
    expect(() =>
      validateDrafts("character", [person("Kit"), person(" KIT ")]),
    ).toThrow();
  });
  it("regenerates from the idea and refines from the writer’s current edits", () => {
    expect(draftPrompt("The harbor", [line, beat], "")).toBe("The harbor");
    const prompt = draftPrompt("The harbor", [line, beat], "Add suspense");
    expect(JSON.parse(prompt).drafts[1].fields).toEqual({
      name: "Rescue",
      chapter: "1 · Docks",
    });
    expect(prompt).toContain("Add suspense");
    expect(() => draftPrompt("x".repeat(10000), [line, beat], "Edit")).toThrow(
      /Shorten/,
    );
  });
  it("does not open a review from a rejected or interrupted run", async () => {
    async function* incomplete() {
      yield {
        v: 1,
        runId: "r",
        seq: 1,
        type: "tool.completed",
        part: {
          type: "tool_call",
          name: "propose_story_changes",
          toolCallId: "p",
          arguments: { summary: "One", changes: [person("Kit")] },
          result: { proposalId: "p" },
        },
      } as AssistantEvent;
    }
    await expect(readDrafts("character", incomplete())).rejects.toThrow(
      /No draft/,
    );
  });
  it("reports the saved prefix and stops before the next entry when an edited name conflicts", async () => {
    const repo = {
      getCharacters: vi.fn(async () => [{ id: "existing", name: "Kit" }]),
      addCharacter: vi.fn(async () => ({ id: "created" })),
    };
    const results = await applyStoryChanges(
      "s",
      { summary: "Family", changes: ["Mara", "Kit", "Eli"].map(person) },
      repo as unknown as StoryChangeRepo,
      { rejectExisting: true },
    );
    expect(results.map((r) => r.status)).toEqual([
      "applied",
      "stale",
      "skipped",
    ]);
    expect(repo.addCharacter).toHaveBeenCalledOnce();
  });
});

describe("named inline edits", () => {
  const abyss = {
    id: "p",
    revision: 2,
    name: "Sunless Abyss",
    description: "Frozen sea",
    history: "Ancient",
    userId: "u",
  };
  const target = { kind: "place" as const, entityId: abyss.id, revision: 2 };
  const change: StoryChange = {
    operation: "place.update",
    label: abyss.name,
    entityId: "p",
    baseRevision: 2,
    fields: { description: "Desert" },
  };
  it("routes quoted and unquoted requests by exact name and retains normal creation", () => {
    for (const request of [
      'edit "sunless abyss" and make it a desert',
      "Please update “Sunless Abyss”",
      "Make Sunless Abyss a desert",
    ]) {
      expect(editTarget("place", request, { places: [abyss] })).toEqual(target);
    }
    expect(
      editTarget("place", "A city where seasons change quickly", {
        places: [abyss],
      }),
    ).toBeUndefined();
    expect(
      editTarget("place", "Create a sister city to Sunless Abyss", {
        places: [abyss],
      }),
    ).toBeUndefined();
    expect(() =>
      editTarget("place", 'edit "Sunless Abyss"', { places: [] }),
    ).toThrow(/No matching/);
    expect(() =>
      editTarget("place", "edit Sunless Abyss", {
        places: [abyss, { ...abyss, id: "another" }],
      }),
    ).toThrow(/More than one/);
  });
  it("refuses to substitute a create, another place or a newer revision", () => {
    expect(validateDrafts("place", [change], target)).toEqual([change]);
    for (const wrong of [
      { ...change, entityId: "other" },
      { ...change, baseRevision: 3 },
      { ...person("Desert"), operation: "place.create" as const },
    ]) {
      expect(() => validateDrafts("place", [wrong], target)).toThrow();
    }
  });
  it("patches only the named place and preserves all unrelated fields", async () => {
    const repo = {
      getPlaces: async () => [abyss],
      updatePlace: vi.fn(async () => abyss),
      addPlace: vi.fn(),
    };
    await applyStoryChanges(
      "s",
      { summary: "Edit", changes: [change] },
      repo as unknown as StoryChangeRepo,
    );
    expect(repo.updatePlace).toHaveBeenCalledWith("s", {
      ...abyss,
      description: "Desert",
    });
    expect(repo.addPlace).not.toHaveBeenCalled();
  });
});
