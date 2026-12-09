import {
  StoryDataConflictError,
  STORY_MEMORY_LIMITS,
  STORY_MEMORY_SECTIONS,
  type StoryMemory,
  type StoryMemoryEntry,
  type StoryMemorySection,
  type storyMemoryRepo,
} from "@novelsync/story-data-client";

export const MEMORY_SECTION_LABELS: Record<StoryMemorySection, string> = {
  rules: "Rules",
  world: "World",
  timeline: "Timeline",
  style: "Style",
  notes: "Notes",
};

export const MEMORY_SECTION_HINTS: Record<StoryMemorySection, string> = {
  rules: "Things that must always or never happen.",
  world: "How the world works: places, magic, technology, society.",
  timeline: "What happened when, and in what order.",
  style: "What to avoid in the prose: words, habits, tropes.",
  notes: "Anything else worth keeping in mind.",
};

export const memoryQueryKey = (storyId: string) =>
  ["story-memory", storyId] as const;

const textLength = (text: string) => [...text.trim()].length;

/** Why the entries cannot be saved, in the writer's words; null when they can. */
export function memoryProblem(entries: StoryMemoryEntry[]): string | null {
  if (entries.length > STORY_MEMORY_LIMITS.entries)
    return `Story memory holds at most ${STORY_MEMORY_LIMITS.entries} entries.`;
  if (entries.some((entry) => textLength(entry.text) === 0))
    return "Write something in each entry, or remove the empty ones.";
  if (
    entries.some(
      (entry) => textLength(entry.text) > STORY_MEMORY_LIMITS.entryChars,
    )
  )
    return `Keep each entry under ${STORY_MEMORY_LIMITS.entryChars} characters.`;
  const total = entries.reduce((sum, entry) => sum + textLength(entry.text), 0);
  if (total > STORY_MEMORY_LIMITS.totalChars)
    return `Story memory is limited to ${STORY_MEMORY_LIMITS.totalChars.toLocaleString()} characters in all.`;
  return null;
}

/** `rules: Mara never swears` → a Rules entry; no recognised prefix → Notes. */
export function parseMemoryNote(input: string): {
  section: StoryMemorySection;
  text: string;
} {
  const match = /^\s*([a-z]+)\s*:\s*([\s\S]*)$/i.exec(input);
  const section = match?.[1].toLowerCase() as StoryMemorySection | undefined;
  if (match && section && STORY_MEMORY_SECTIONS.includes(section)) {
    return { section, text: match[2].trim() };
  }
  return { section: "notes", text: input.trim() };
}

/**
 * The entries with one more added, or null when the same text is already
 * remembered. Callers check `memoryProblem` on the result before saving.
 */
export function withMemoryEntry(
  entries: StoryMemoryEntry[],
  entry: Omit<StoryMemoryEntry, "id" | "revision"> & { id?: string },
): StoryMemoryEntry[] | null {
  const wanted = entry.text.trim().toLowerCase();
  if (entries.some((existing) => existing.text.trim().toLowerCase() === wanted))
    return null;
  return [
    ...entries,
    { ...entry, id: entry.id ?? crypto.randomUUID(), text: entry.text.trim() },
  ];
}

type MemoryRepo = Pick<typeof storyMemoryRepo, "get" | "save">;

/**
 * Save `/remember [section:] <note>` as a writer entry. One retry covers a
 * save that raced another; the reply says what happened in the writer's words.
 */
export async function rememberNote(
  storyId: string,
  input: string,
  repo: MemoryRepo,
): Promise<{ message: string; saved?: StoryMemory }> {
  const { section, text } = parseMemoryNote(input);
  if (!text) return { message: "Add what to remember after the section name." };
  const label = MEMORY_SECTION_LABELS[section];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const current = await repo.get(storyId);
    const entries = withMemoryEntry(current.entries, {
      section,
      text,
      origin: "writer",
    });
    if (!entries) return { message: "Story memory already has that." };
    const problem = memoryProblem(entries);
    if (problem) return { message: problem };
    try {
      const saved = await repo.save(storyId, current.revision, entries);
      return {
        message: `Remembered under ${label}. I'll keep it in mind for this story; edit it any time in Memory.`,
        saved,
      };
    } catch (error) {
      if (!(error instanceof StoryDataConflictError) || attempt === 1)
        throw error;
    }
  }
  throw new Error("unreachable");
}
