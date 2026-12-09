import { describe, expect, it, vi } from "vitest";
import type {
  ProposeStoryChangesArgs,
  StoryChange,
} from "@novelsync/assistant-contracts";
import { proposeStoryChangesSchema } from "@novelsync/assistant-contracts";
import {
  StoryDataConflictError,
  type StoryMemory,
  type StoryMemoryEntry,
} from "@novelsync/story-data-client";
import {
  applyStoryChanges,
  isStale,
  type StoryChangeRepo,
} from "@/components/chat/storyChangeApply";
import { parseRememberCommand } from "@/components/chat/slashCommands";
import {
  memoryProblem,
  parseMemoryNote,
  rememberNote,
  withMemoryEntry,
} from "@/lib/storyMemory";

const rule: StoryMemoryEntry = {
  id: "mem-1",
  section: "rules",
  text: "Mara never swears.",
  origin: "writer",
  revision: 2,
};

function memoryRepo(initial: StoryMemoryEntry[] = [rule], revision = 3) {
  let doc: StoryMemory = { storyId: "story-1", entries: initial, revision };
  return {
    get: vi.fn(async () => doc),
    save: vi.fn(
      async (_storyId: string, rev: number, entries: StoryMemoryEntry[]) => {
        if (rev !== doc.revision) throw new StoryDataConflictError();
        doc = { ...doc, entries, revision: doc.revision + 1 };
        return doc;
      },
    ),
  };
}

const proposalOf = (...changes: StoryChange[]): ProposeStoryChangesArgs => ({
  summary: "Remember this.",
  changes,
});
const noRepo = {} as StoryChangeRepo;

describe("/remember", () => {
  it("parses the command as a whole word only", () => {
    expect(parseRememberCommand("/remember")).toBe("");
    expect(parseRememberCommand(" /REMEMBER rules: x ")).toBe("rules: x");
    expect(parseRememberCommand("/remembering the war")).toBeNull();
  });

  it("files a note under a named section, else under Notes", () => {
    expect(parseMemoryNote("Rules: Mara never swears")).toEqual({
      section: "rules",
      text: "Mara never swears",
    });
    expect(parseMemoryNote("Note to self: tea at five")).toEqual({
      section: "notes",
      text: "Note to self: tea at five",
    });
  });

  it("saves a writer entry and says where it went", async () => {
    const repo = memoryRepo();
    const { message, saved } = await rememberNote(
      "story-1",
      "world: The river runs north.",
      repo,
    );
    expect(message).toMatch(/^Remembered under World/);
    expect(saved?.entries.at(-1)).toMatchObject({
      section: "world",
      text: "The river runs north.",
      origin: "writer",
    });
  });

  it("does not repeat an entry and retries once after a race", async () => {
    const repo = memoryRepo();
    await expect(
      rememberNote("story-1", "rules: MARA NEVER SWEARS.", repo),
    ).resolves.toEqual({ message: "Story memory already has that." });

    const racing = memoryRepo();
    racing.save.mockRejectedValueOnce(new StoryDataConflictError());
    const { saved } = await rememberNote("story-1", "A new fact.", racing);
    expect(racing.get).toHaveBeenCalledTimes(2);
    expect(saved?.entries).toHaveLength(2);
  });

  it("refuses what story-data would refuse, before sending", () => {
    expect(memoryProblem([{ ...rule, text: "x".repeat(501) }])).toMatch(/500/);
    expect(memoryProblem([{ ...rule, text: "  " }])).toMatch(/Write something/);
    const many = Array.from({ length: 13 }, (_, i) => ({
      ...rule,
      id: String(i),
      text: "y".repeat(500),
    }));
    expect(memoryProblem(many)).toMatch(/6,000/);
    expect(
      withMemoryEntry([rule], { ...rule, text: " mara never swears. " }),
    ).toBeNull();
  });
});

describe("applying an accepted memory proposal", () => {
  const create: StoryChange = {
    operation: "memory.create",
    fields: { text: "The lighthouse is dark.", section: "world" },
    label: "The lighthouse is dark.",
  };
  const update: StoryChange = {
    operation: "memory.update",
    entityId: "mem-1",
    fields: { section: "style" },
    baseRevision: 2,
    label: "Mara never swears.",
  };

  it("adds an assistant entry and updates one in place", async () => {
    const memory = memoryRepo();
    const results = await applyStoryChanges(
      "story-1",
      proposalOf(create, update),
      noRepo,
      { memory },
    );
    expect(results.map((r) => r.status)).toEqual(["applied", "applied"]);
    const entries = memory.save.mock.calls[1][2];
    expect(entries[0]).toMatchObject({
      id: "mem-1",
      section: "style",
      text: rule.text,
    });
    expect(entries[1]).toMatchObject({ section: "world", origin: "assistant" });
  });

  it("refuses an update whose entry changed since the draft", async () => {
    const memory = memoryRepo([{ ...rule, revision: 3 }]);
    const [result] = await applyStoryChanges(
      "story-1",
      proposalOf(update),
      noRepo,
      {
        memory,
      },
    );
    expect(result.status).toBe("stale");
    expect(memory.save).not.toHaveBeenCalled();
  });

  it("marks a stale entry on the card, and waits for memory to load", () => {
    expect(isStale(update, {})).toBeUndefined();
    expect(isStale(update, { memory: [rule] })).toBe(false);
    expect(isStale(update, { memory: [{ ...rule, revision: 4 }] })).toBe(true);
  });

  it("accepts only memory fields on a memory change", () => {
    expect(
      proposeStoryChangesSchema.safeParse(proposalOf(create)).success,
    ).toBe(true);
    const bad = { ...create, fields: { ...create.fields, name: "x" } };
    expect(proposeStoryChangesSchema.safeParse(proposalOf(bad)).success).toBe(
      false,
    );
  });
});
