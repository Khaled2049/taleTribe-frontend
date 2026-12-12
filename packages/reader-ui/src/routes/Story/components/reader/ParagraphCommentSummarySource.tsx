import { useEffect } from "react";
import type { ParagraphCommentSummary } from "@novelsync/story-data-client";
import { useParagraphCommentSummary } from "../../../../hooks/queries/useParagraphCommentQueries.js";

// A separate component so ChapterReader only needs a QueryClient once a story
// has comments to fetch; a guest reader with no story renders without one.
export function ParagraphCommentSummarySource({
  storyId,
  chapterId,
  onChange,
}: {
  storyId: string;
  chapterId: string;
  onChange: (chapterId: string, summary?: ParagraphCommentSummary) => void;
}) {
  const { data } = useParagraphCommentSummary(storyId, chapterId, true);
  useEffect(() => {
    onChange(chapterId, data);
  }, [chapterId, data, onChange]);
  return null;
}
