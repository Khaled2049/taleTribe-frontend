import { request } from "../request.js";

// KEEP IN SYNC with story-data internal/store/story_memory.go.
export const STORY_MEMORY_SECTIONS = [
  "rules",
  "world",
  "timeline",
  "style",
  "notes",
] as const;
export const STORY_MEMORY_LIMITS = {
  entries: 50,
  entryChars: 500,
  totalChars: 6000,
} as const;

export type StoryMemorySection = (typeof STORY_MEMORY_SECTIONS)[number];

export interface StoryMemoryEntry {
  id: string;
  section: StoryMemorySection;
  text: string;
  /** `assistant` marks an accepted assistant suggestion; it never changes. */
  origin: "writer" | "assistant";
  /** Server-assigned; ignored on input. */
  revision?: number;
}

/** Revision 0 means nothing has been saved; the first save sends If-Match: 0. */
export interface StoryMemory {
  storyId: string;
  entries: StoryMemoryEntry[];
  revision: number;
  updatedAt?: string;
}

export const storyMemoryRepo = {
  get(storyId: string, signal?: AbortSignal) {
    return request<StoryMemory>(`/v1/stories/${storyId}/memory`, {
      auth: "required",
      label: "Story memory request",
      signal,
    });
  },
  save(storyId: string, revision: number, entries: StoryMemoryEntry[]) {
    return request<StoryMemory>(`/v1/stories/${storyId}/memory`, {
      auth: "required",
      method: "PUT",
      revision,
      body: { entries },
      label: "Story memory save",
    });
  },
};
