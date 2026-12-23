import { infiniteQueryOptions, useInfiniteQuery } from "@tanstack/react-query";
import { queryKeys } from "./queryKeys";
import { guestbookRepo } from "@novelsync/story-data-client";
import { IGuestbookEntry } from "@novelsync/story-data-client";

type PageParam = string | undefined;

export type NoteFilter = "question" | "appreciation" | "review" | undefined;
type EntryPage = {
  pinnedId?: string;
  entries: IGuestbookEntry[];
  nextCursor?: string;
  /** Only present on the classic single-owner wall (useGuestbookEntries) — the Wall's combined feed has no single "owner" to count against. */
  totalCount?: number;
  viewerBlocked?: boolean;
};

export function useGuestbookEntries(
  ownerId: string | undefined,
  viewerId: string | null | undefined,
  kind?: NoteFilter,
) {
  return useInfiniteQuery({
    ...guestbookEntriesQuery(ownerId ?? "", viewerId ?? null, kind),
    // An unknown viewer means auth is still resolving. An explicit null is a
    // signed-out visitor and is safe to fetch anonymously.
    enabled: !!ownerId && viewerId !== undefined,
  });
}

export const guestbookEntriesQuery = (
  ownerId: string,
  viewerId: string | null,
  kind?: NoteFilter,
) =>
  infiniteQueryOptions<
    EntryPage,
    Error,
    { pages: EntryPage[] },
    readonly ["guestbook", string, string | null, NoteFilter?],
    PageParam
  >({
    queryKey: kind
      ? (["guestbook", ownerId, viewerId, kind] as const)
      : ([...queryKeys.guestbook.byOwner(ownerId), viewerId] as const),
    queryFn: ({ pageParam }) =>
      kind
        ? guestbookRepo.listEntries(ownerId, pageParam, kind)
        : guestbookRepo.listEntries(ownerId, pageParam),
    initialPageParam: undefined as PageParam,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    staleTime: 1000 * 60 * 2,
  });

export type WallFilter = "all" | "following" | "mine" | "community";

export function useWallFeed(
  viewerId: string | null | undefined,
  filter: WallFilter,
  kind?: IGuestbookEntry["kind"],
) {
  return useInfiniteQuery({
    ...wallFeedQuery(viewerId ?? "", filter, kind),
    enabled: !!viewerId,
  });
}

export const wallFeedQuery = (
  viewerId: string,
  filter: WallFilter,
  kind?: IGuestbookEntry["kind"],
) =>
  infiniteQueryOptions<
    EntryPage,
    Error,
    { pages: EntryPage[] },
    readonly [
      "guestbook",
      "wall",
      WallFilter,
      string,
      IGuestbookEntry["kind"]?,
    ],
    PageParam
  >({
    queryKey: kind
      ? (["guestbook", "wall", filter, viewerId, kind] as const)
      : (["guestbook", "wall", filter, viewerId] as const),
    queryFn: ({ pageParam }) =>
      kind
        ? guestbookRepo.listWall(filter, pageParam, kind)
        : guestbookRepo.listWall(filter, pageParam),
    initialPageParam: undefined as PageParam,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    staleTime: 1000 * 60 * 2,
  });
