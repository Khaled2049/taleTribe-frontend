import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  paragraphCommentRepo,
  type Comment,
  type ParagraphCommentSummary,
} from "@novelsync/story-data-client";
import { queryKeys } from "./queryKeys.js";

/** A paragraph's thread, or the comments whose paragraph has changed. */
export type ParagraphThreadTarget =
  { kind: "paragraph"; index: number; anchor: string } | "detached";

export function threadKey(target: ParagraphThreadTarget): string {
  return target === "detached"
    ? "detached"
    : `${target.index}:${target.anchor}`;
}

export function useParagraphCommentSummary(
  storyId: string | undefined,
  chapterId: string | undefined,
  enabled: boolean,
) {
  return useQuery<ParagraphCommentSummary>({
    queryKey: queryKeys.comments.paragraphSummary(storyId!, chapterId!),
    queryFn: () => paragraphCommentRepo.getSummary(storyId!, chapterId!),
    enabled: enabled && !!storyId && !!chapterId,
    staleTime: 1000 * 30,
  });
}

export function useParagraphThread(
  storyId: string,
  chapterId: string,
  target: ParagraphThreadTarget | null,
) {
  return useQuery<Comment[]>({
    queryKey: queryKeys.comments.paragraphThread(
      storyId,
      chapterId,
      target ? threadKey(target) : "none",
    ),
    queryFn: () =>
      paragraphCommentRepo.getThread(
        storyId,
        chapterId,
        target === "detached"
          ? "detached"
          : { index: target!.index, anchor: target!.anchor },
      ),
    enabled: !!target,
    staleTime: 1000 * 30,
  });
}

/**
 * Applies the viewer's own writes to the open thread at once and refreshes
 * the counts behind them, as useCommentCache does for story comments.
 */
export function useParagraphCommentCache(
  storyId: string,
  chapterId: string,
  target: ParagraphThreadTarget | null,
) {
  const queryClient = useQueryClient();

  const key = target ? threadKey(target) : "none";
  const threadQueryKey = useMemo(
    () => queryKeys.comments.paragraphThread(storyId, chapterId, key),
    [storyId, chapterId, key],
  );

  const refreshCounts = useCallback(
    () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.comments.paragraphSummary(storyId, chapterId),
      }),
    [queryClient, storyId, chapterId],
  );

  const upsert = useCallback(
    (comment: Comment) => {
      queryClient.setQueryData<Comment[]>(threadQueryKey, (current) => {
        const rest = (current ?? []).filter((c) => c.id !== comment.id);
        return [...rest, comment].sort(
          (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
        );
      });
      void refreshCounts();
    },
    [queryClient, refreshCounts, threadQueryKey],
  );

  // A removed comment with replies stays as a tombstone, so refetch rather
  // than guess which comments the server kept.
  const remove = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: threadQueryKey }),
      refreshCounts(),
    ]);
  }, [queryClient, refreshCounts, threadQueryKey]);

  /** After a 409: reload the chapter text and every anchor that came with it. */
  const reloadChapter = useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.stories.chapter(storyId, chapterId),
        }),
        refreshCounts(),
        queryClient.invalidateQueries({
          queryKey: queryKeys.comments.paragraphThreads(storyId, chapterId),
        }),
      ]),
    [queryClient, refreshCounts, storyId, chapterId],
  );

  return { upsert, remove, refreshCounts, reloadChapter };
}
