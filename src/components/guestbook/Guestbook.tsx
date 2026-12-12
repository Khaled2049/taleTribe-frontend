import { ReviewButton } from "@/components/reviews/ReviewEditor";
import { useGuestbookMutations } from "@/hooks/queries/useGuestbookMutations";
import React, { useEffect, useMemo, useState } from "react";
import { Loader } from "lucide-react";
import { useInView } from "react-intersection-observer";
import { IGuestbookEntry } from "@novelsync/story-data-client";
import { IUser } from "@/types/IUser";
import { rateLimitMessage } from "@/lib/rateLimitError";
import WallPostCard from "./WallPostCard";
import { FeedError, FeedRefreshButton } from "./FeedStatus";
import { WallFeedSkeleton } from "./WallSkeleton";
import { feedView } from "@/lib/guestbookWall";
import { appScrollContainer } from "@/lib/scrollContainer";
import SignGuestbookForm from "./SignGuestbookForm";
import { GuestbookPolicyContext } from "./guestbookPolicyContext";
import {
  canPostOnWall,
  normalizePolicy,
  wallClosedReason,
} from "@/lib/guestbookPolicy";
import {
  useGuestbookEntries,
  type NoteFilter,
} from "@/hooks/queries/useGuestbookQueries";

interface GuestbookProps {
  preview?: boolean;
  ownerId: string;
  viewerId: string | null;
  currentUser: IUser | null;
  /** From the owner's public profile; absent reads as "everyone". */
  guestbookPolicy?: unknown;
  ownerUsername: string;
  /** Bubbles the wall's total entry count up for the tab row's "{n} entries" label. */
  onEntryCountChange?: (count: number) => void;
}

const Guestbook: React.FC<GuestbookProps> = ({
  ownerId,
  viewerId,
  currentUser,
  guestbookPolicy,
  ownerUsername,
  preview,
  onEntryCountChange,
}) => {
  const [kind, setKind] = useState<NoteFilter>();
  const [isSigning, setIsSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    data,
    isError,
    error: loadError,
    isFetching,
    isRefetching,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
    refetch,
  } = useGuestbookEntries(ownerId, viewerId, kind);

  const policy = normalizePolicy(guestbookPolicy);
  const blocked = data?.pages[0]?.viewerBlocked;
  const canPost =
    !blocked &&
    canPostOnWall({
      policy,
      ownerId,
      viewerId,
      viewerFollowing: currentUser?.following ?? [],
      viewerFollowers: currentUser?.followers ?? [],
    });
  const closedReason = blocked
    ? "You cannot post on this guestbook."
    : canPost
      ? ""
      : wallClosedReason(policy, ownerUsername);

  const mutations = useGuestbookMutations(viewerId);

  const pinnedId = data?.pages[0]?.pinnedId;
  const entries = useMemo(() => {
    const rows = data?.pages.flatMap((page) => page.entries) ?? [];
    const pin = pinnedId && rows.find((row) => row.id === pinnedId);
    return pin ? [pin, ...rows.filter((row) => row.id !== pinnedId)] : rows;
  }, [data, pinnedId]);
  // A fresh object every render would re-render each context reader, memoized
  // or not.
  const policyContext = useMemo(
    () => ({ canPost, policy, closedReason }),
    [canPost, policy, closedReason],
  );
  const totalCount = data?.pages[0]?.totalCount;
  const view = feedView({ hasData: !!data, isError, count: entries.length });

  // The margin only widens the root's box. Against the viewport it is clipped
  // by the scrolling <main>, so the next page would not start early.
  const [scrollRoot, setScrollRoot] = useState<Element | null>(null);
  useEffect(() => setScrollRoot(appScrollContainer()), []);
  const { ref: loadMoreRef, inView } = useInView({
    root: scrollRoot,
    threshold: 0,
    rootMargin: "200px",
  });

  useEffect(() => {
    if (inView && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [inView, hasNextPage, isFetchingNextPage, fetchNextPage]);

  useEffect(() => {
    if (!kind && totalCount !== undefined) onEntryCountChange?.(totalCount);
  }, [kind, totalCount, onEntryCountChange]);

  const handleSign = async (
    content: string,
    options: Pick<IGuestbookEntry, "story" | "spoiler" | "kind">,
  ) => {
    if (!currentUser) return;

    setIsSigning(true);
    setError(null);

    const tempId = `temp-${crypto.randomUUID()}`;
    const optimisticEntry: IGuestbookEntry = {
      id: tempId,
      ownerId,
      ownerUsername,
      content,
      ...options,
      createdAt: new Date(),
      authorUsername: currentUser.username || "unknown",
      authorId: currentUser.uid,
      commentCount: 0,
      upvoteCount: 0,
      downvoteCount: 0,
      userVote: null,
    };

    try {
      await mutations.createEntry(optimisticEntry);
      if (kind && kind !== options.kind) setKind(undefined);
    } catch (err) {
      console.error("Error signing guestbook:", err);
      setError(
        rateLimitMessage(
          err,
          "Failed to sign the guestbook. Please try again.",
        ),
      );
      throw err;
    } finally {
      setIsSigning(false);
    }
  };

  return (
    <GuestbookPolicyContext.Provider value={policyContext}>
      <section>
        {preview && policy !== "nobody" && (
          <div inert className="pointer-events-none">
            <SignGuestbookForm
              ownerId={ownerId}
              ownerUsername={ownerUsername}
              onSubmit={async () => {}}
            />
          </div>
        )}
        {preview && policy !== "everyone" && (
          <p className="mb-5 font-ui text-sm text-ns-ink-muted">
            {wallClosedReason(policy, ownerUsername)}
          </p>
        )}
        {!preview && (
          <div className="mb-4 text-ns-accent text-sm font-ui">
            <ReviewButton ownerId={ownerId} />
          </div>
        )}
        {currentUser && canPost && (
          <SignGuestbookForm
            key={ownerId}
            ownerId={ownerId}
            ownerUsername={ownerUsername}
            onSubmit={handleSign}
            isLoading={isSigning}
          />
        )}

        {currentUser && !canPost && (
          <p className="mb-6 px-4 py-3 rounded-ns border border-ns-border bg-ns-surface font-ui text-sm text-ns-ink-secondary">
            {closedReason}
          </p>
        )}

        {error && (
          <div className="mb-4 px-4 py-3 bg-ns-accent-subtle border border-ns-accent/20 rounded-ns font-ui text-sm text-ns-destructive">
            {error}
          </div>
        )}
        {isError && (
          <div className="mb-4">
            <FeedError
              message={
                loadError instanceof Error
                  ? loadError.message
                  : "Failed to load the guestbook."
              }
              onRetry={() => refetch()}
              isRetrying={isFetching}
            />
          </div>
        )}

        <div
          role="group"
          aria-label="Filter guestbook entries"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4 text-sm font-ui text-ns-ink-secondary"
        >
          {([undefined, "question", "appreciation", "review"] as const).map(
            (value) => (
              <button
                key={value ?? "all"}
                aria-pressed={kind === value}
                className="py-1 aria-pressed:text-ns-accent aria-pressed:underline underline-offset-4"
                onClick={() => setKind(value)}
              >
                {value === "question"
                  ? "Questions"
                  : value === "appreciation"
                    ? "Appreciation"
                    : value === "review"
                      ? "Reviews"
                      : "All"}
              </button>
            ),
          )}
          <span className="ml-auto">
            <FeedRefreshButton
              onRefresh={() => refetch()}
              isRefreshing={isRefetching && !isFetchingNextPage}
            />
          </span>
        </div>
        {view === "loading" ? (
          <WallFeedSkeleton />
        ) : view === "error" ? null : view === "empty" ? (
          <div className="text-center py-16">
            <p className="font-heading text-title font-light text-ns-ink-muted mb-1">
              {kind === "question"
                ? "No questions yet"
                : kind === "appreciation"
                  ? "No appreciation notes yet"
                  : kind === "review"
                    ? "No shared reviews yet"
                    : "No notes yet"}
            </p>
            <p className="font-ui text-sm text-ns-ink-muted">
              {kind === "review"
                ? "Reviews shared with this guestbook appear here."
                : preview
                  ? "Visitors can start a conversation here."
                  : !currentUser
                    ? "Sign in to leave a note."
                    : canPost
                      ? kind === "question"
                        ? "Ask about a character or a choice the author made."
                        : "Which moment in a story stayed with you?"
                      : closedReason}
            </p>
          </div>
        ) : (
          <div>
            <div className="flex flex-col gap-3.5">
              {entries.map((entry) => (
                <WallPostCard
                  key={entry.id}
                  entry={entry}
                  pinned={entry.id === pinnedId}
                  currentUser={currentUser}
                  contextLineOverride={`${entry.review ? "shared a review" : entry.kind === "question" ? "asked a question" : entry.kind === "appreciation" ? "left appreciation" : "left a note"} on ${ownerUsername}'s page`}
                />
              ))}
            </div>

            <div
              ref={loadMoreRef}
              className="h-10 flex items-center justify-center"
            >
              {isFetchingNextPage && (
                <Loader className="animate-spin text-ns-accent" size={20} />
              )}
            </div>

            {!hasNextPage && (
              <div className="text-center py-8">
                <p className="font-ui text-xs text-ns-ink-muted tracking-wide">
                  · · ·
                </p>
              </div>
            )}
          </div>
        )}
      </section>
    </GuestbookPolicyContext.Provider>
  );
};

export default Guestbook;
