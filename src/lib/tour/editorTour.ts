import { lazy } from "react";
import { storyWorkspaceRepo } from "@novelsync/story-data-client";
import { useFocusModeStore } from "@/stores/focusModeStore";
import type { Tour, TourContext } from "./types";

// Lazy: tour definitions load with the layout shell, framer-motion should not.
const SlashDemo = lazy(() =>
  import("@/components/tour/EditorDemos").then((m) => ({
    default: m.SlashDemo,
  })),
);
const AssistantDemo = lazy(() =>
  import("@/components/tour/EditorDemos").then((m) => ({
    default: m.AssistantDemo,
  })),
);

const EDITOR_PATH = "editorPath";
const STORY_EDITOR = /^\/create\/[0-9a-f-]{36}\/?$/i;
const IN_STORY = /^\/create\/([0-9a-f-]{36})(\/|$)/i;

export const isStoryEditorPath = (pathname: string) =>
  STORY_EDITOR.test(pathname);

/**
 * The story the editor tour runs in: the one open now, else the writer's most
 * recently edited story. Null (no stories yet) skips every step.
 */
async function editorRoute(ctx: TourContext): Promise<string | null> {
  if (!(EDITOR_PATH in ctx.values)) {
    const open = IN_STORY.exec(window.location.pathname)?.[1];
    let id = open;
    if (!id) {
      const page = await storyWorkspaceRepo
        .getUserStoriesPage(1)
        .catch(() => null);
      id = page?.stories[0]?.id;
    }
    ctx.setValue(EDITOR_PATH, id ? `/create/${id}` : "");
  }
  return ctx.values[EDITOR_PATH] || null;
}

// Focus mode hides every panel the tour points at.
const leaveFocusMode = async () =>
  useFocusModeStore.getState().setFocusMode(false);

const step = {
  route: editorRoute,
  matches: isStoryEditorPath,
  beforeShow: leaveFocusMode,
};

export const editorTour: Tour = {
  id: "editor",
  version: 1,
  steps: [
    {
      ...step,
      id: "canvas",
      anchor: "editor-canvas",
      placement: "left",
      media: SlashDemo,
      title: "Write here",
      body: "Each chapter is its own page, and it saves as you type. Type / on an empty line for headings, scene breaks, lists and images.",
    },
    {
      ...step,
      id: "story-bible",
      anchor: "workspace-nav",
      placement: "right",
      title: "Your story bible",
      body: "Plot, Characters and Places keep track of your world. Voice learns how you write, and Memory holds facts the assistant should never forget.",
    },
    {
      ...step,
      id: "assistant",
      anchor: "assistant",
      placement: "left",
      optional: true,
      waitMs: 3000,
      media: AssistantDemo,
      title: "The Story Assistant",
      body: "It can read your whole story. Ask it questions, plan a scene, or let it suggest edits. Nothing changes until you approve it.",
    },
    {
      ...step,
      id: "publish",
      anchor: "editor-publish",
      placement: "top",
      title: "Share it when you're ready",
      body: "Chapters stay private drafts until you release them. Publish the story to put it on the shelves for readers.",
    },
    {
      ...step,
      id: "done",
      title: "That's the editor",
      body: "Happy writing.",
      nextLabel: "Start writing",
    },
  ],
};
