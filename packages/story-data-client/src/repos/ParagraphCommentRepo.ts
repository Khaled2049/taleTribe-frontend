import { request } from "../request.js";
import type { Comment } from "../types/IComment.js";
import { toComment, type ApiComment } from "./StorySocialRepo.js";

/** One commentable paragraph of a released chapter, in reading order. */
export interface ParagraphCommentCount {
  index: number;
  /** The paragraph's fingerprint; send it back when starting a thread. */
  anchor: string;
  count: number;
}

export interface ParagraphCommentSummary {
  paragraphs: ParagraphCommentCount[];
  /** Comments whose paragraph's text has since changed. */
  detachedCount: number;
}

export type ParagraphCommentTarget =
  { paragraphIndex: number; anchor: string } | { parentId: string };

/**
 * Comments on single paragraphs of a released chapter. Edit, delete and like
 * use storySocialRepo, since a paragraph comment is a story comment with an
 * anchor. A 409 from create means the chapter changed since it was loaded.
 */
class ParagraphCommentRepo {
  private base(storyId: string, chapterId: string, isPublic: boolean) {
    return `/v1/${isPublic ? "public/" : ""}stories/${storyId}/chapters/${chapterId}/paragraph-comments`;
  }

  getSummary(storyId: string, chapterId: string) {
    return request<ParagraphCommentSummary>(
      `${this.base(storyId, chapterId, true)}/summary`,
      { auth: "optional", label: "Paragraph comment summary" },
    );
  }

  async getThread(
    storyId: string,
    chapterId: string,
    paragraph: { index: number; anchor: string } | "detached",
  ): Promise<Comment[]> {
    const query =
      paragraph === "detached"
        ? "detached=true"
        : new URLSearchParams({
            anchor: paragraph.anchor,
            index: String(paragraph.index),
          }).toString();
    const comments = await request<ApiComment[]>(
      `${this.base(storyId, chapterId, true)}?${query}`,
      { auth: "optional", label: "Paragraph comments" },
    );
    return comments.map(toComment);
  }

  async create(
    storyId: string,
    chapterId: string,
    target: ParagraphCommentTarget,
    message: string,
  ): Promise<Comment> {
    return toComment(
      await request<ApiComment>(this.base(storyId, chapterId, false), {
        method: "POST",
        body: { message, ...target },
        auth: "required",
        label: "Paragraph comment",
      }),
    );
  }
}

export const paragraphCommentRepo = new ParagraphCommentRepo();
export type { ParagraphCommentRepo };
