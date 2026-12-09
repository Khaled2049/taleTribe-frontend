import { describe, expect, it, vi } from "vitest";
import {
  StoryDataConflictError,
  type AssistantCheckpoint,
  type Chapter,
  type Character,
  type CheckpointItem,
  type PlotLine,
} from "@novelsync/story-data-client";
import {
  applyStoryChanges,
  type StoryChangeRepo,
} from "@/components/chat/storyChangeApply";
import {
  checkpointsFrom,
  rewindCheckpoints,
  rewindLeftChanges,
  rewindSummary,
  type RewindDeps,
} from "@/components/chat/checkpointRewind";
import type { ChapterRestore } from "@/components/editor/EditorBridge";

const mina: Character = {
  id: "char-1",
  name: "Mina",
  personality: "Guarded.",
  relationships: [],
  userId: "uid-1",
  revision: 4,
};

function checkpoint(
  id: string,
  createdAt: string,
  items: CheckpointItem[],
  messageKey = "a1",
): AssistantCheckpoint {
  return { id, threadId: "t1", messageKey, approvalId: id, items, createdAt };
}

function deps(overrides: Partial<RewindDeps["world"]> = {}) {
  const world = {
    getCharacters: vi.fn(async () => [
      { ...mina, personality: "Reckless.", revision: 5 },
    ]),
    updateCharacter: vi.fn(async (_s: string, x: Character) => x),
    deleteCharacter: vi.fn(async () => undefined),
    getPlaces: vi.fn(async () => [
      { id: "place-9", name: "Hospital", userId: "", revision: 1 },
    ]),
    updatePlace: vi.fn(),
    deletePlace: vi.fn(async () => undefined),
    getPlots: vi.fn(async (): Promise<PlotLine[]> => []),
    updatePlotMeta: vi.fn(),
    deletePlot: vi.fn(),
    updateEvent: vi.fn(),
    deleteEvent: vi.fn(),
    ...overrides,
  };
  const memory = {
    get: vi.fn(async () => ({
      storyId: "s",
      revision: 3,
      entries: [
        {
          id: "m1",
          section: "rules" as const,
          text: "New",
          origin: "assistant" as const,
          revision: 2,
        },
      ],
    })),
    save: vi.fn(async () => ({ storyId: "s", revision: 4, entries: [] })),
  };
  const chapters = {
    restoreOpen: vi.fn(
      async (
        _chapterId: string,
        _html: string,
        _afterRevision: number,
      ): Promise<ChapterRestore> => ({ status: "not_open" }),
    ),
    read: vi.fn(
      async (): Promise<Chapter | null> =>
        ({ id: "ch1", revision: 8, title: "One" }) as Chapter,
    ),
    write: vi.fn(
      async (_chapter: Chapter, _html: string): Promise<number | undefined> =>
        9,
    ),
  };
  return { world, memory, chapters } as unknown as RewindDeps & {
    world: typeof world;
    memory: typeof memory;
    chapters: typeof chapters;
  };
}

const updateItem: CheckpointItem = {
  kind: "character",
  op: "update",
  entityId: "char-1",
  label: "Mina",
  before: { ...mina },
  afterRevision: 5,
};
const createItem: CheckpointItem = {
  kind: "place",
  op: "create",
  entityId: "place-9",
  label: "Hospital",
  before: null,
  afterRevision: 1,
};

describe("recording what an apply wrote", () => {
  it("captures the record before an update and the revision after", async () => {
    const recorded: CheckpointItem[] = [];
    const repo = {
      getCharacters: vi.fn(async () => [mina]),
      updateCharacter: vi.fn(async (_s: string, x: Character) => ({
        ...x,
        revision: 5,
      })),
      getPlaces: vi.fn(async () => []),
      addPlace: vi.fn(async (_s: string, x: object) => ({
        ...x,
        id: "place-9",
        revision: 1,
      })),
    };
    await applyStoryChanges(
      "story-1",
      {
        summary: "x",
        changes: [
          {
            operation: "character.update",
            entityId: "char-1",
            baseRevision: 4,
            label: "Mina",
            fields: { personality: "Reckless." },
          },
          {
            operation: "place.create",
            label: "Hospital",
            fields: { name: "Hospital" },
          },
        ],
      },
      repo as unknown as StoryChangeRepo,
      { record: (item) => recorded.push(item) },
    );
    expect(recorded).toEqual([updateItem, createItem]);
  });
});

describe("rewinding checkpoints", () => {
  it("restores updates and deletes creates, newest first", async () => {
    const d = deps();
    const marked = vi.fn(async () => undefined);
    const older = checkpoint("c1", "2026-12-01T00:00:00Z", [updateItem]);
    const newer = checkpoint("c2", "2026-12-02T00:00:00Z", [createItem]);
    const outcomes = await rewindCheckpoints("s", [older, newer], d, marked);

    expect(outcomes.map((o) => [o.item.label, o.status])).toEqual([
      ["Hospital", "restored"],
      ["Mina", "restored"],
    ]);
    expect(d.world.deletePlace).toHaveBeenCalledWith("s", "place-9", 1);
    const sent = vi.mocked(d.world.updateCharacter).mock.calls[0][1];
    expect(sent.personality).toBe("Guarded.");
    expect(sent.revision).toBe(5);
    expect(marked.mock.calls.map((call) => (call as unknown[])[0])).toEqual([
      newer,
      older,
    ]);
  });

  it("leaves a record the writer edited since, and reports it", async () => {
    const d = deps({
      getCharacters: vi.fn(async () => [{ ...mina, revision: 6 }]),
    });
    const outcomes = await rewindCheckpoints(
      "s",
      [checkpoint("c1", "1", [updateItem])],
      d,
      vi.fn(async () => undefined),
    );
    expect(outcomes[0].status).toBe("conflict");
    expect(d.world.updateCharacter).not.toHaveBeenCalled();
    expect(rewindSummary(outcomes)).toMatch(/Mina was edited since/);
  });

  it("reports a server conflict, a vanished record and skips rewound turns", async () => {
    const d = deps({
      updateCharacter: vi.fn(async () => {
        throw new StoryDataConflictError("moved");
      }),
      getPlaces: vi.fn(async () => []),
    });
    const done = { ...checkpoint("c0", "0", [updateItem]), rewoundAt: "x" };
    const outcomes = await rewindCheckpoints(
      "s",
      [done, checkpoint("c1", "1", [updateItem, createItem])],
      d,
      vi.fn(async () => undefined),
    );
    expect(outcomes.map((o) => o.status)).toEqual(["gone", "conflict"]);
  });

  it("keeps a checkpoint with a failed item open and retries only that item", async () => {
    let placeAttempts = 0;
    const d = deps({
      deletePlace: vi.fn(async () => {
        placeAttempts += 1;
        if (placeAttempts === 1) throw new Error("network");
      }),
    });
    const marked = vi.fn(async () => undefined);
    const first = checkpoint("c1", "1", [updateItem, createItem]);
    const outcomes = await rewindCheckpoints("s", [first], d, marked);
    expect(outcomes.map((o) => o.status)).toEqual(["failed", "restored"]);
    expect(rewindLeftChanges(outcomes)).toBe(true);
    expect(marked).toHaveBeenLastCalledWith(first, [
      { index: 1, status: "failed" },
      { index: 0, status: "restored" },
    ]);

    // Story-data left it open, with the results of the first try.
    const open = {
      ...first,
      rewindResults: [
        { index: 1, status: "failed" as const },
        { index: 0, status: "restored" as const },
      ],
    };
    const retry = await rewindCheckpoints("s", [open], d, marked);
    expect(retry.map((o) => o.status)).toEqual(["restored"]);
    expect(d.world.updateCharacter).toHaveBeenCalledOnce();
    expect(marked).toHaveBeenLastCalledWith(open, [
      { index: 1, status: "restored" },
      { index: 0, status: "restored" },
    ]);
  });

  it("removes an assistant memory entry and restores a closed chapter", async () => {
    const d = deps();
    await rewindCheckpoints(
      "s",
      [
        checkpoint("c1", "1", [
          {
            kind: "memory",
            op: "create",
            entityId: "m1",
            label: "New",
            before: null,
            afterRevision: 2,
          },
          {
            kind: "chapter",
            op: "update",
            entityId: "ch1",
            label: "One",
            before: { html: "<p>Old</p>" },
            afterRevision: 8,
          },
        ]),
      ],
      d,
      vi.fn(async () => undefined),
    );
    expect(d.chapters.write).toHaveBeenCalledWith(
      expect.objectContaining({ id: "ch1" }),
      "<p>Old</p>",
    );
    expect(d.memory.save).toHaveBeenCalledWith("s", 3, []);
  });

  describe("two turns that edited the same chapter", () => {
    // Revision 1 -> 2 in the first turn, 2 -> 3 in the second.
    const edit = (afterRevision: number, html: string): CheckpointItem => ({
      kind: "chapter",
      op: "update",
      entityId: "ch1",
      label: "One",
      before: { html, revision: afterRevision - 1 },
      afterRevision,
    });
    const turns = [
      checkpoint("c1", "1", [edit(2, "<p>First</p>")]),
      checkpoint("c2", "2", [edit(3, "<p>Second</p>")]),
    ];

    it("rewinds both, checking the older against the revision the undo left", async () => {
      const d = deps();
      let revision = 3;
      d.chapters.read.mockImplementation(
        async () => ({ id: "ch1", revision, title: "One" }) as Chapter,
      );
      d.chapters.write.mockImplementation(async () => (revision += 1));
      const outcomes = await rewindCheckpoints(
        "s",
        turns,
        d,
        vi.fn(async () => undefined),
      );
      expect(outcomes.map((o) => o.status)).toEqual(["restored", "restored"]);
      expect(d.chapters.write.mock.calls.map((call) => call[1])).toEqual([
        "<p>Second</p>",
        "<p>First</p>",
      ]);
    });

    it("does the same through the open editor", async () => {
      const d = deps();
      let revision = 3;
      d.chapters.restoreOpen.mockImplementation(
        async (
          _id: string,
          _html: string,
          after: number,
        ): Promise<ChapterRestore> => {
          if (after !== revision) return { status: "conflict" };
          revision += 1;
          return { status: "restored", revision };
        },
      );
      const outcomes = await rewindCheckpoints(
        "s",
        turns,
        d,
        vi.fn(async () => undefined),
      );
      expect(outcomes.map((o) => o.status)).toEqual(["restored", "restored"]);
    });

    it("still refuses the older one when the newer one could not be undone", async () => {
      const d = deps();
      d.chapters.read.mockImplementation(
        async () => ({ id: "ch1", revision: 5, title: "One" }) as Chapter,
      );
      const outcomes = await rewindCheckpoints(
        "s",
        turns,
        d,
        vi.fn(async () => undefined),
      );
      expect(outcomes.map((o) => o.status)).toEqual(["conflict", "conflict"]);
      expect(d.chapters.write).not.toHaveBeenCalled();
    });

    it("refuses the older one when someone else wrote between the turns", async () => {
      const d = deps();
      let revision = 3;
      d.chapters.read.mockImplementation(
        async () => ({ id: "ch1", revision, title: "One" }) as Chapter,
      );
      d.chapters.write.mockImplementation(async () => (revision += 1));
      // The second turn started from revision 4: the writer saved revision 3.
      const gap = [
        checkpoint("c1", "1", [edit(2, "<p>First</p>")]),
        checkpoint("c2", "2", [
          { ...edit(5, "<p>Second</p>"), before: { html: "", revision: 4 } },
        ]),
      ];
      revision = 5;
      const outcomes = await rewindCheckpoints(
        "s",
        gap,
        d,
        vi.fn(async () => undefined),
      );
      expect(outcomes.map((o) => o.status)).toEqual(["restored", "conflict"]);
    });
  });

  it("keeps the turn while a change it meant to undo is still in the story", () => {
    const item = updateItem;
    expect(rewindLeftChanges([{ item, status: "restored" }])).toBe(false);
    expect(rewindLeftChanges([{ item, status: "gone" }])).toBe(false);
    expect(rewindLeftChanges([{ item, status: "failed" }])).toBe(true);
    expect(rewindLeftChanges([{ item, status: "conflict" }])).toBe(true);
  });

  it("picks the turn and every later one", () => {
    const list = [
      checkpoint("c1", "1", [updateItem], "a1"),
      checkpoint("c2", "2", [createItem], "a2"),
      { ...checkpoint("c3", "3", [createItem], "a3"), rewoundAt: "x" },
    ];
    const keys = ["u1", "a1", "u2", "a2", "u3", "a3"];
    expect(checkpointsFrom(list, keys, "a2").map((c) => c.id)).toEqual(["c2"]);
    expect(checkpointsFrom(list, keys, "a1").map((c) => c.id)).toEqual([
      "c1",
      "c2",
    ]);
    expect(checkpointsFrom(list, keys, "missing")).toEqual([]);
  });
});
