import { useGuestbookMutations } from "@/hooks/queries/useGuestbookMutations";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useInView } from "react-intersection-observer";
import { Link } from "react-router-dom";
import { Loader, Settings2, User } from "lucide-react";
import { FeedError } from "@/components/guestbook/FeedStatus";
import {
  WallFeedSkeleton,
  WallPageSkeleton,
} from "@/components/guestbook/WallSkeleton";
import { useAuthContext } from "@/contexts/AuthContext";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import { getCurrentUid, useAuthIdentity } from "@novelsync/platform-auth";
import { useGuestbookPolicy } from "@/hooks/queries/useUserQueries";
import { SEOHead } from "@/components/seo/SEOHead";
import GuestbookTabs from "@/components/guestbook/GuestbookTabs";
import WallComposer from "@/components/guestbook/WallComposer";
import WallFilters from "@/components/guestbook/WallFilters";
import WallPostCard from "@/components/guestbook/WallPostCard";
import GuestbookAccessCard from "@/components/guestbook/GuestbookAccessCard";
import GuestbookAccessMenu from "@/components/guestbook/GuestbookAccessMenu";
import NewMembers from "@/components/guestbook/NewMembers";
import FollowingSidebar, {
  FollowingDrawer,
} from "@/components/guestbook/FollowingSidebar";
import { normalizePolicy } from "@/lib/guestbookPolicy";
import { feedView, groupByDay } from "@/lib/guestbookWall";
import { IGuestbookEntry } from "@novelsync/story-data-client";
import { rateLimitMessage } from "@/lib/rateLimitError";
import { useWallFeed, WallFilter } from "@/hooks/queries/useGuestbookQueries";
import FeedPager from "@/components/guestbook/FeedPager";
import FeedModeToggle from "@/components/guestbook/FeedModeToggle";
import { useStoredState } from "@/hooks/useStoredState";
import { appScrollContainer } from "@/lib/scrollContainer";
import { tourAnchor } from "@/lib/tour/anchors";
import {
  doomCheckpoint,
  FEED_MODE_KEY,
  knownPageCount,
  PAGER_HINTS_KEY,
  parseFeedMode,
} from "@/lib/feedPaging";

const parseFlag = (raw: string | null) => raw === "1";
const serializeFlag = (value: boolean) => (value ? "1" : "0");

/**
 * The personal, strictly reverse-chronological combined feed: your own
 * posts, posts by people you follow (wherever they posted), and notes left
 * on your own page. Replaces the old "visit one wall at a time" model as
 * the signed-in user's home base in the social area.
 */
const WallPage: React.FC = () => {
  const { user: hydratedUser, loading: authLoading } = useAuthContext();
  const identity = useAuthIdentity();
  const identityReady = !identity.loading && identity.uid === getCurrentUid();
  // Authentication identifies the viewer before the app profile/follow graph
  // is ready. A previous account's hydrated user must never accompany this uid.
  const user =
    identityReady && hydratedUser?.uid === identity.uid ? hydratedUser : null;
  // Both sidebars fetch on mount, so a CSS `hidden` alone would still spend
  // their requests on a phone. Mount only what this breakpoint shows.
  const { isLgUp } = useBreakpoint();
  const [filter, setFilterState] = useState<WallFilter>("all");
  const [kind, setKind] = useState<IGuestbookEntry["kind"]>();
  const [mode, setMode] = useStoredState(FEED_MODE_KEY, parseFeedMode);
  const [hintsDismissed, setHintsDismissed] = useStoredState(
    PAGER_HINTS_KEY,
    parseFlag,
    serializeFlag,
  );
  const [page, setPage] = useState(1);
  const [loadingPage, setLoadingPage] = useState<number | null>(null);
  const feedTopRef = useRef<HTMLDivElement>(null);
  const [isPosting, setIsPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  const { data: guestbookPolicy, isLoading: policyLoading } =
    useGuestbookPolicy(user?.uid);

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
  } = useWallFeed(identityReady ? identity.uid : null, filter, kind);

  const mutations = useGuestbookMutations(user?.uid ?? null);

  const entries = useMemo(
    () => data?.pages.flatMap((p) => p.entries) ?? [],
    [data],
  );
  const loadedPages = data?.pages.length ?? 0;
  // A refetch can return fewer pages than were loaded, so clamp rather than trust state.
  const currentPage = Math.min(page, Math.max(1, loadedPages));
  const totalPages = knownPageCount(loadedPages, !!hasNextPage);
  const isLastPage = currentPage >= loadedPages && !hasNextPage;
  const visibleEntries = useMemo(
    () =>
      mode === "pages"
        ? (data?.pages[currentPage - 1]?.entries ?? [])
        : entries,
    [mode, data, currentPage, entries],
  );

  // "Today" and "Yesterday" go stale at midnight, so the day is a dependency.
  const view = feedView({ hasData: !!data, isError, count: entries.length });
  const today = new Date().toDateString();
  const rows = useMemo(
    () => groupByDay(visibleEntries, new Date(today)),
    [visibleEntries, today],
  );

  const setFilter = (next: WallFilter) => {
    setFilterState(next);
    setPage(1);
  };

  const goToPage = async (next: number) => {
    if (next > loadedPages) {
      setLoadingPage(next);
      try {
        const result = await fetchNextPage();
        if ((result.data?.pages.length ?? 0) < next) return;
      } finally {
        setLoadingPage(null);
      }
    }
    setPage(next);
    feedTopRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  // The margin only widens the root's box. Against the viewport it is clipped
  // by the scrolling <main>, so the next page would not start early.
  const [scrollRoot, setScrollRoot] = useState<Element | null>(null);
  useEffect(() => setScrollRoot(appScrollContainer()), []);
  const { ref: loadMoreRef, inView } = useInView({
    root: scrollRoot,
    threshold: 0,
    rootMargin: "200px",
    skip: mode !== "scroll",
  });
  useEffect(() => {
    if (mode === "scroll" && inView && hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [mode, inView, hasNextPage, isFetchingNextPage, fetchNextPage]);
  const handlePost = async (
    content: string,
    options: Pick<IGuestbookEntry, "story" | "spoiler" | "kind" | "discovery">,
  ) => {
    if (!user) return;
    setIsPosting(true);
    setPostError(null);

    const tempId = `temp-${crypto.randomUUID()}`;
    const optimisticEntry: IGuestbookEntry = {
      id: tempId,
      ownerId: user.uid,
      ownerUsername: user.username || undefined,
      content,
      ...options,
      createdAt: new Date(),
      authorUsername: user.username || "unknown",
      authorId: user.uid,
      commentCount: 0,
      upvoteCount: 0,
      downvoteCount: 0,
      userVote: null,
    };
    try {
      await mutations.createEntry(optimisticEntry);
      setPage(1);
      if (kind && kind !== (options.kind ?? "note")) setKind(undefined);
      if (
        filter === "following" ||
        (filter === "community" && !options.discovery?.community)
      )
        setFilter("mine");
    } catch (err) {
      console.error("Error posting to wall:", err);
      setPostError(rateLimitMessage(err, "Failed to post. Please try again."));
      throw err;
    } finally {
      setIsPosting(false);
    }
  };

  if (!identityReady || (authLoading && !identity.uid)) {
    return <WallPageSkeleton title="Your guestbook" />;
  }

  if (!identity.uid) {
    return (
      <div className="min-h-screen bg-ns-bg flex items-center justify-center px-4">
        <div className="bg-ns-elevated border border-ns-border rounded-ns-xl p-8 max-w-sm w-full text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-ns-surface border border-ns-border flex items-center justify-center">
            <User className="w-6 h-6 text-ns-ink-muted" />
          </div>
          <h1 className="font-heading text-xl text-ns-ink mb-2">
            Sign in to see your guestbook
          </h1>
          <Link
            to="/sign-in"
            className="inline-flex items-center justify-center px-4 py-2 rounded-ns bg-ns-accent text-white font-ui text-sm hover:opacity-90 transition-opacity"
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  let postsSeen = 0;

  return (
    <div className="min-h-screen bg-ns-bg">
      <SEOHead title="Your guestbook" noindex />
      <div className="max-w-[1320px] mx-auto px-4 sm:px-10 py-8 sm:py-9">
        <header className="mb-6" {...tourAnchor("guestbook-tabs")}>
          <h1 className="sr-only">Your guestbook</h1>
          <GuestbookTabs
            active="wall"
            action={
              <Link
                to="/guestbook/settings"
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-ui text-sm font-medium text-ns-ink-secondary no-underline transition-colors hover:bg-ns-surface hover:text-ns-ink"
              >
                <Settings2 size={15} aria-hidden="true" />
                Personalize
              </Link>
            }
          />
        </header>

        {/* Mobile toolbar: the people list on the left as a drawer trigger, the
            one setting on the right as a menu. Together they stand in for both
            desktop sidebars, which is what lets the feed start at the top. */}
        {user && !isLgUp && (
          <div className="lg:hidden mb-5 flex items-center gap-3">
            <FollowingDrawer following={user.following ?? []} />
            <GuestbookAccessMenu
              userId={user.uid}
              current={guestbookPolicy}
              isLoading={policyLoading}
              className="ml-auto"
            />
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[208px_minmax(0,1fr)_248px] lg:gap-14">
          {user && isLgUp && (
            <div className="hidden lg:sticky lg:top-6 lg:col-start-1 lg:row-start-1 lg:block">
              <FollowingSidebar following={user.following ?? []} />
            </div>
          )}

          <div className="mx-auto flex w-full min-w-0 max-w-[660px] flex-col gap-6 lg:col-start-2 lg:row-start-1">
            {user ? (
              <div {...tourAnchor("guestbook-composer")}>
                <WallComposer
                  currentUser={user}
                  policy={normalizePolicy(guestbookPolicy)}
                  onSubmit={handlePost}
                  isLoading={isPosting}
                />
              </div>
            ) : authLoading ? (
              <div
                className="h-28 animate-pulse rounded-ns-lg border border-ns-border bg-ns-surface"
                aria-label="Loading composer"
              />
            ) : null}

            {postError && (
              <div className="px-4 py-3 bg-ns-accent-subtle border border-ns-destructive/20 rounded-ns font-ui text-sm text-ns-destructive">
                {postError}
              </div>
            )}

            <div ref={feedTopRef} className="mt-2 scroll-mt-4">
              <WallFilters
                filter={filter}
                kind={kind}
                onKind={(next) => {
                  setPage(1);
                  setKind(next);
                }}
                onChange={setFilter}
                onRefresh={() => refetch()}
                isRefreshing={isRefetching && !isFetchingNextPage}
              />
            </div>

            {isError && (
              <FeedError
                message={
                  loadError instanceof Error
                    ? loadError.message
                    : "Failed to load your wall."
                }
                onRetry={() => refetch()}
                isRetrying={isFetching}
              />
            )}

            {view === "loading" ? (
              <WallFeedSkeleton />
            ) : view === "error" ? null : view === "empty" ? (
              <div className="text-center py-16">
                <p className="font-heading text-title font-light text-ns-ink-muted mb-1">
                  Your wall is quiet
                </p>
                <p className="font-ui text-sm text-ns-ink-muted">
                  {kind
                    ? "No matching posts. Try another post type."
                    : filter === "community"
                      ? "Only posts explicitly shared with Community appear here."
                      : filter === "all"
                        ? "Post something, or follow more writers in People."
                        : filter === "following"
                          ? "Nobody you follow has posted yet."
                          : "Nothing on your own wall yet."}
                </p>
              </div>
            ) : (
              <div className="-mt-4 flex flex-col">
                {rows.map((row, i) => {
                  if (row.isDivider) {
                    return (
                      <h2
                        key={`divider-${i}`}
                        className="pb-3 pt-7 font-heading text-xl italic text-ns-ink-secondary"
                      >
                        {row.label}
                      </h2>
                    );
                  }
                  const checkpoint =
                    mode === "scroll" ? doomCheckpoint(++postsSeen) : null;
                  return (
                    <React.Fragment key={row.entry.id}>
                      <WallPostCard entry={row.entry} currentUser={user} />
                      {checkpoint && hasNextPage && (
                        <p className="py-3 text-center font-heading italic text-[15px] text-ns-accent">
                          {checkpoint}
                        </p>
                      )}
                    </React.Fragment>
                  );
                })}

                {mode === "pages" ? (
                  <FeedPager
                    page={currentPage}
                    total={totalPages}
                    isLastPage={isLastPage}
                    loadingPage={loadingPage}
                    showHints={!hintsDismissed}
                    onDismissHints={() => setHintsDismissed(true)}
                    onChange={(next) => void goToPage(next)}
                  />
                ) : hasNextPage ? (
                  <div ref={loadMoreRef} className="text-center pt-5 pb-1">
                    <button
                      type="button"
                      onClick={() => fetchNextPage()}
                      disabled={isFetchingNextPage}
                      className="inline-flex items-center gap-2 font-ui text-[13.5px] font-bold text-ns-accent border border-ns-border bg-ns-elevated rounded-full px-6 py-2.5 hover:border-ns-border-strong transition-colors disabled:opacity-50"
                    >
                      {isFetchingNextPage && (
                        <Loader className="animate-spin" size={14} />
                      )}
                      Older posts
                    </button>
                  </div>
                ) : (
                  <p className="pt-5 text-center font-ui text-[12.5px] text-ns-ink-muted">
                    You reached the bottom of an infinite scroll. Impressive.
                    Now go outside.
                  </p>
                )}
              </div>
            )}

            {view === "posts" && (
              <div className="flex justify-center pt-2">
                <FeedModeToggle mode={mode} onChange={setMode} />
              </div>
            )}
          </div>

          {/* Desktop only — on mobile this column's one interactive element is
              the toolbar menu above, so the card would just repeat it. */}
          {user && isLgUp && (
            <div className="hidden lg:sticky lg:top-6 lg:col-start-3 lg:row-start-1 lg:flex lg:flex-col lg:gap-10">
              <GuestbookAccessCard
                userId={user.uid}
                current={guestbookPolicy}
                isLoading={policyLoading}
              />
              <div {...tourAnchor("guestbook-new-members")}>
                <NewMembers
                  viewerId={user.uid}
                  following={user.following ?? []}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WallPage;
