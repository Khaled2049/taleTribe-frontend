import { SavedStories } from "@/components/guestbook/DiscoveryCards";
import { FollowedStories } from "./components/FollowedStories";
import { lazy, Suspense, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, BookOpen } from "lucide-react";
import { toast } from "sonner";

import { useAuthIdentity } from "@novelsync/platform-auth";
import {
  StoryDataError,
  type ReaderUpdate,
  type Story,
} from "@novelsync/story-data-client";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ApiError } from "@/cloudFunctions";
import { StoryRow } from "./components/StoryRow";
import { ContinueReadingList } from "./components/ContinueReadingList";
import { ShelfList, ShelfPager } from "@/components/story/ShelfPager";
import {
  useOwnerStoryPages,
  OWNER_STORY_PAGE_SIZE,
} from "@/hooks/queries/ownerStories";
import { useStoryEarnings } from "@/hooks/queries/useStoryEarnings";
import {
  useDeleteStory,
  useTogglePublishStory,
  useUpdateStoryMetadata,
  useUpdateStoryCover,
} from "@/hooks/queries/useStoryQueries";
import {
  useRecentlyRead,
  useClearReadingHistory,
} from "@/hooks/queries/useUserQueries";
import { prefetchWorkspace } from "@/routes/Story/prefetchWorkspace";
import { UserStoryRowSkeleton } from "./UserStoriesSkeleton";
import { workspaceStoryQuery } from "@/hooks/queries/workspaceStory";

const loadStoryEditModal = () =>
  import("./components/StoryEditModal").then((module) => ({
    default: module.StoryEditModal,
  }));
const StoryEditModal = lazy(loadStoryEditModal);
const StoryMetadataModal = lazy(() => import("./StoryMetadataModal"));

interface ActionError {
  title: string;
  message: string;
}

// A refusal carries the server's own reason, usually a lowercase fragment;
// anything else (5xx, network) falls back to the action's generic copy.
const actionErrorMessage = (error: unknown, fallback: string) => {
  let reason: unknown;
  if (error instanceof StoryDataError && error.status < 500) {
    reason = error.message;
  } else if (error instanceof ApiError) {
    reason = error.response.data.error;
  }
  if (typeof reason !== "string" || !reason.trim()) return fallback;
  const text = reason.trim();
  const sentence = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
};

const tabs = {
  writing: "Writing",
  reading: "Reading",
  saved: "Saved",
  following: "Following",
} as const;

const UserStories = () => {
  const identity = useAuthIdentity();
  const uid = identity.uid ?? undefined;
  const [operationLoading, setOperationLoading] = useState<string | null>(null);
  const [editingStory, setEditingStory] = useState<Story | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [actionError, setActionError] = useState<ActionError | null>(null);
  const [activeTab, setActiveTab] = useState<keyof typeof tabs>("writing");
  const [requestedPage, setPage] = useState(0);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const {
    data: storyPages,
    isPending: storiesPending,
    isError: storiesError,
    error: storiesErrorValue,
    hasNextPage,
    isFetchNextPageError,
    refetch,
    fetchNextPage,
    isFetchingNextPage,
  } = useOwnerStoryPages(uid);
  const summary = storyPages?.pages[0]?.summary;
  const total = summary?.totalStories ?? 0;
  // A legacy API response can contain the whole shelf in one batch.
  const loaded = storyPages?.pages.flatMap((batch) => batch.stories) ?? [];
  const lastLoaded = Math.max(
    0,
    Math.ceil(loaded.length / OWNER_STORY_PAGE_SIZE) - 1,
  );
  const page = Math.min(requestedPage, lastLoaded);
  const start = page * OWNER_STORY_PAGE_SIZE;
  const stories = loaded.slice(start, start + OWNER_STORY_PAGE_SIZE);
  const earnings = useStoryEarnings(
    uid,
    activeTab === "writing" ? stories.map((story) => story.id) : [],
  );

  const goToPage = async (next: number) => {
    if (next > lastLoaded) {
      if (!hasNextPage) return;
      const result = await fetchNextPage({ cancelRefetch: false });
      if (result.isError) return;
    }
    setPage(next);
  };

  const {
    data: recentlyRead = [],
    isPending: recentlyReadPending,
    isError: recentlyReadError,
    error: recentlyReadErrorValue,
  } = useRecentlyRead(uid, 50, activeTab === "reading");

  const loading = identity.loading || (!!uid && storiesPending);
  const recentlyReadLoading = activeTab === "reading" && recentlyReadPending;

  const deleteStory = useDeleteStory(uid);
  const togglePublish = useTogglePublishStory(uid);
  const updateMetadata = useUpdateStoryMetadata(uid);
  const updateCover = useUpdateStoryCover(uid);
  const clearHistory = useClearReadingHistory(uid);

  const editStory = (storyId: string) => navigate(`/create/${storyId}`);
  const prefetchEditor = (storyId: string) =>
    prefetchWorkspace(uid ?? null, storyId);

  const reportError = (title: string, fallback: string) => (error: unknown) =>
    setActionError({ title, message: actionErrorMessage(error, fallback) });

  const handleDeleteStory = (storyId: string) => {
    setOperationLoading(storyId);
    deleteStory.mutate(storyId, {
      onError: reportError(
        "Can't delete this story",
        "Something went wrong and the story was not deleted. Please try again.",
      ),
      onSettled: () => setOperationLoading(null),
    });
  };

  // handlePublish in the repo toggles isPublished, so the same mutation
  // both publishes a draft and unpublishes a live story.
  const handleTogglePublishStory = (storyId: string) => {
    setOperationLoading(storyId);
    const wasPublished = stories.find((s) => s.id === storyId)?.isPublished;
    togglePublish.mutate(storyId, {
      onError: reportError(
        wasPublished
          ? "Can't unpublish this story"
          : "Can't publish this story",
        "Something went wrong and the story was not updated. Please try again.",
      ),
      onSettled: () => setOperationLoading(null),
    });
  };

  const handleSaveMetadata = async (
    storyId: string,
    data: {
      title: string;
      description: string;
      category?: string;
      tags?: string[];
      targetAudience?: string;
      language?: string;
      copyright?: string;
      paragraphCommentsOpen?: boolean;
      readerUpdate?: ReaderUpdate;
    },
  ) => {
    await updateMetadata.mutateAsync({ storyId, data });
  };

  const handleImageUpdate = (
    storyId: string,
    imageFile: File | null,
    previewUrl: string | null,
  ) => {
    setOperationLoading(storyId);
    updateCover.mutate(
      { storyId, imageFile, previewUrl },
      {
        onError: reportError(
          "Can't update the cover",
          "Something went wrong and the cover was not updated. Please try again.",
        ),
        onSettled: () => setOperationLoading(null),
      },
    );
  };

  const handleClearReadingHistory = () => {
    clearHistory.mutate(undefined, {
      onError: reportError(
        "Can't clear reading history",
        "Something went wrong and your reading history was not cleared. Please try again.",
      ),
    });
  };

  const handleEditDetails = async (storyId: string) => {
    if (!uid) return;
    setOperationLoading(storyId);
    try {
      const [story] = await Promise.all([
        queryClient.fetchQuery(workspaceStoryQuery(uid, storyId)),
        loadStoryEditModal(),
      ]);
      if (!story) throw new Error("Story not found");
      setEditingStory(story);
    } catch {
      toast.error("Could not open story details. Please try again.");
    } finally {
      setOperationLoading(null);
    }
  };

  const publishedCount = summary?.publishedCount ?? 0;
  const draftCount = total - publishedCount;
  const totalViews = summary?.totalViews ?? 0;
  const totalEthEarnings = stories.reduce(
    (sum, s) => sum + parseFloat(earnings.data?.[s.id]?.eth || "0"),
    0,
  );
  const totalUsdcEarnings = stories.reduce(
    (sum, s) => sum + parseFloat(earnings.data?.[s.id]?.usdc || "0"),
    0,
  );
  const hasEarnings = totalEthEarnings > 0 || totalUsdcEarnings > 0;

  return (
    <>
      <div className="min-h-screen bg-ns-bg text-ns-ink transition-colors duration-300">
        <div className="mx-auto max-w-4xl px-4 pb-24 pt-7 sm:px-6 sm:pt-10">
          {/* Page header */}
          <div className="flex items-center justify-between gap-3 mb-6">
            <h1 className="font-heading text-3xl leading-tight sm:text-4xl">
              My Shelf
            </h1>

            <button
              onClick={() => setIsCreating(true)}
              data-cy="new-story"
              className="flex items-center justify-center gap-1.5 px-3 py-2 sm:px-4 sm:py-2.5 bg-ns-accent hover:bg-ns-accent-hover text-white text-xs sm:text-sm font-ui font-medium rounded-ns transition-colors flex-shrink-0"
            >
              <Plus className="w-4 h-4" />
              New Story
            </button>
          </div>

          <nav
            aria-label="Shelf sections"
            className="flex items-center justify-between gap-3 border-b border-ns-border font-ui text-sm"
          >
            <div className="flex w-full justify-between gap-2 sm:w-auto sm:gap-7">
              {(Object.keys(tabs) as (keyof typeof tabs)[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                  className={`-mb-px border-b-2 pb-3 pt-1 font-medium transition-colors ${activeTab === tab ? "border-ns-accent text-ns-ink" : "border-transparent text-ns-ink-secondary hover:text-ns-accent"}`}
                >
                  {tabs[tab]}
                </button>
              ))}
            </div>
            {activeTab === "writing" && !!total && (
              <span className="hidden pb-2 text-xs text-ns-ink-secondary sm:block">
                {draftCount} {draftCount === 1 ? "draft" : "drafts"} ·{" "}
                {publishedCount} published
                {totalViews > 0 && ` · ${totalViews.toLocaleString()} views`}
              </span>
            )}
          </nav>
          {activeTab === "writing" && (
            <>
              {storiesError && !isFetchNextPageError && (
                <p
                  role="alert"
                  className="py-5 font-ui text-sm text-ns-destructive"
                >
                  {storiesErrorValue instanceof Error
                    ? storiesErrorValue.message
                    : "Couldn’t load your stories."}{" "}
                  <button className="underline" onClick={() => void refetch()}>
                    Try again
                  </button>
                </p>
              )}
              {/* Loading state */}
              {loading && (
                <div className="divide-y divide-ns-border">
                  {[...Array(OWNER_STORY_PAGE_SIZE)].map((_, i) => (
                    <UserStoryRowSkeleton key={i} />
                  ))}
                </div>
              )}

              {/* Empty state */}
              {!loading && !storiesError && stories.length === 0 && (
                <div className="py-24 text-center">
                  <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-ns-surface border border-ns-border flex items-center justify-center">
                    <BookOpen className="w-7 h-7 text-ns-ink-muted" />
                  </div>
                  <h2 className="font-heading text-2xl text-ns-ink mb-2">
                    No stories yet
                  </h2>
                  <p className="font-ui text-sm text-ns-ink-secondary mb-6">
                    Begin writing your first story.
                  </p>
                  <button
                    onClick={() => setIsCreating(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-ns-accent hover:bg-ns-accent-hover text-white text-sm font-ui font-medium rounded-ns transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Write a story
                  </button>
                </div>
              )}

              {/* Story list */}
              {!loading && stories.length > 0 && (
                <>
                  <div className="divide-y divide-ns-border">
                    {stories.map((story) => (
                      <StoryRow
                        key={story.id}
                        story={{
                          ...story,
                          earnings: earnings.data?.[story.id],
                        }}
                        onEdit={editStory}
                        onEditIntent={prefetchEditor}
                        onDelete={handleDeleteStory}
                        onPublish={handleTogglePublishStory}
                        onUnpublish={handleTogglePublishStory}
                        onEditDetails={(id) => void handleEditDetails(id)}
                        onImageUpdate={handleImageUpdate}
                        isLoading={operationLoading === story.id}
                      />
                    ))}
                  </div>
                  <ShelfPager
                    page={page}
                    total={total}
                    onPage={goToPage}
                    busy={isFetchingNextPage}
                  />
                  {isFetchNextPageError && (
                    <p
                      role="alert"
                      className="mt-2 text-center font-ui text-sm text-ns-destructive"
                    >
                      Couldn’t load the next page.{" "}
                      <button
                        className="underline"
                        onClick={() => void goToPage(page + 1)}
                      >
                        Try again
                      </button>
                    </p>
                  )}
                  {(earnings.isError || hasEarnings) && (
                    <p className="mt-4 font-ui text-xs text-ns-ink-muted">
                      {earnings.isError ? (
                        "Earnings unavailable"
                      ) : (
                        <>
                          Earnings on this page
                          {totalEthEarnings > 0 &&
                            ` · ${totalEthEarnings.toFixed(4)} ETH`}
                          {totalUsdcEarnings > 0 &&
                            ` · ${totalUsdcEarnings.toFixed(2)} USDC`}
                        </>
                      )}
                    </p>
                  )}
                </>
              )}
            </>
          )}

          {uid && activeTab === "saved" && <SavedStories uid={uid} />}
          {uid && activeTab === "following" && <FollowedStories uid={uid} />}
          {activeTab === "reading" && (
            <div className="pt-5">
              {recentlyReadError && (
                <p role="alert" className="font-ui text-sm text-ns-destructive">
                  {recentlyReadErrorValue instanceof Error
                    ? recentlyReadErrorValue.message
                    : "Couldn’t load your reading history."}
                </p>
              )}
              <ShelfList items={recentlyRead}>
                {(items) => (
                  <ContinueReadingList
                    items={items}
                    loading={recentlyReadLoading}
                    error={recentlyReadError}
                    onOpen={(storyId) => navigate(`/story/${storyId}`)}
                    onClear={handleClearReadingHistory}
                    onExplore={() => navigate("/stories")}
                  />
                )}
              </ShelfList>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!actionError}
        onOpenChange={(open) => !open && setActionError(null)}
        title={actionError?.title ?? ""}
        description={actionError?.message ?? ""}
        confirmLabel="Got it"
        variant="danger"
        hideCancel
        onConfirm={() => setActionError(null)}
      />

      {editingStory && (
        <Suspense fallback={null}>
          <StoryEditModal
            story={editingStory}
            onSave={handleSaveMetadata}
            onClose={() => setEditingStory(null)}
          />
        </Suspense>
      )}

      {uid && isCreating && (
        <Suspense fallback={null}>
          <StoryMetadataModal
            isOpen={isCreating}
            onClose={() => setIsCreating(false)}
            userId={uid}
          />
        </Suspense>
      )}
    </>
  );
};

export default UserStories;
