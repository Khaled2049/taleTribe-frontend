import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { queryKeys } from "@/hooks/queries/queryKeys";
import { bookClubRepo } from "@/routes/BookClub/bookClubRepo";
import type { IReadingProgress } from "@/types/IClub";

const SAVE_DELAY_MS = 600;

/**
 * The viewer's chapter in a club, saved shortly after the last tap so that
 * stepping through several chapters is one write.
 */
export function useChapterProgress(
  clubId: string,
  uid: string,
  saved: IReadingProgress | undefined,
) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<number | null>(null);
  const pending = useRef<{ chapter: number; notes?: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Saves run one after another: two in flight could land out of order.
  const queue = useRef<Promise<void>>(Promise.resolve());

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    queue.current = queue.current.then(async () => {
      try {
        const result = await bookClubRepo.updateReadingProgress(
          clubId,
          uid,
          next.chapter,
          next.notes,
        );
        const queryKey = queryKeys.bookClubs.progress(clubId);
        // A poll that started before the write would put the old chapter back.
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<IReadingProgress[]>(queryKey, (current) => [
          ...(current ?? []).filter((p) => p.userId !== result.userId),
          result,
        ]);
      } catch (error) {
        console.error("Failed to save reading progress:", error);
        toast.error("We couldn't save your chapter. Please try again.");
      }
      setDraft((current) => (current === next.chapter ? null : current));
    });
  }, [clubId, uid, queryClient]);

  const setChapter = (chapter: number) => {
    setDraft(chapter);
    pending.current = { chapter, notes: saved?.notes };
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  };

  // Leaving the page must not drop a tap that has not been sent yet.
  useEffect(() => flush, [flush]);

  return { chapter: draft ?? saved?.currentChapter ?? 0, setChapter };
}
