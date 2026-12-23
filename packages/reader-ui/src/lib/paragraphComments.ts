import {
  StoryDataConflictError,
  StoryDataError,
  type ParagraphCommentSummary,
} from "@novelsync/story-data-client";
import type { ChapterBlock } from "../types/IReader.js";

export interface ParagraphBubble {
  anchor: string;
  count: number;
}

/**
 * Pairs the server's paragraphs with the rendered ones. Returns null when the
 * two disagree on how many paragraphs there are: the text changed under one
 * of them, or the parsers drifted, and either way a bubble could land on the
 * wrong paragraph, so none are shown.
 */
export function paragraphBubbles(
  blocks: readonly ChapterBlock[],
  summary: ParagraphCommentSummary | undefined,
): Map<number, ParagraphBubble> | null {
  if (!summary) return null;
  const rendered = blocks.filter((b) => b.paragraphIndex !== undefined).length;
  if (rendered !== summary.paragraphs.length) return null;
  return new Map(
    summary.paragraphs.map((p) => [
      p.index,
      { anchor: p.anchor, count: p.count },
    ]),
  );
}

export interface CommentLink {
  paragraph: number;
  commentId?: string;
}

/** Reads `#p-14` or `#p-14/c-<commentId>`. */
export function parseCommentLink(hash: string): CommentLink | null {
  const match = /^#?p-(\d{1,5})(?:\/c-([0-9a-f-]{36}))?$/i.exec(hash);
  if (!match) return null;
  return {
    paragraph: Number(match[1]),
    ...(match[2] ? { commentId: match[2].toLowerCase() } : {}),
  };
}

export function commentLink(link: CommentLink): string {
  return `#p-${link.paragraph}${link.commentId ? `/c-${link.commentId}` : ""}`;
}

export type CommentWriteProblem =
  "paragraph_changed" | "rate_limited" | "forbidden" | "gone" | "failed";

/**
 * Classifies a failed paragraph comment write by status, never by message
 * text. A create has no revision, so its only 409 is a changed paragraph.
 */
export function commentWriteProblem(error: unknown): CommentWriteProblem {
  if (error instanceof StoryDataConflictError) return "paragraph_changed";
  if (!(error instanceof StoryDataError)) return "failed";
  switch (error.status) {
    case 429:
      return "rate_limited";
    // A ban and a story with comments turned off both answer 403.
    case 403:
      return "forbidden";
    case 404:
      return "gone";
    default:
      return "failed";
  }
}

export const COMMENT_PROBLEM_TEXT: Record<CommentWriteProblem, string> = {
  paragraph_changed:
    "This chapter was just updated. The latest text is loading; your comment is still here.",
  rate_limited: "You've reached today's comment limit.",
  forbidden: "You can't comment on this story right now.",
  gone: "This chapter is no longer available.",
  failed: "Your comment couldn't be posted. Try again.",
};
