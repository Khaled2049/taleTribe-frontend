import { request } from "../request.js";
import type { Comment } from "../types/IComment.js";

export interface StorySocialSummary {
  likeCount: number;
  averageRating?: number;
  ratingsCount: number;
}

export interface StorySocialMe {
  liked: boolean;
  rating?: number;
}

export interface ApiComment {
  id: string;
  storyId: string;
  message: string;
  userId: string;
  parentId?: string;
  authorUsername?: string;
  likeCount: number;
  likedByMe: boolean;
  createdAt: string;
  updatedAt: string;
  chapterId?: string;
  anchor?: string;
  paragraphIndex?: number;
  excerpt?: string;
  removed?: "author" | "owner" | "admin";
}

export function toComment(comment: ApiComment): Comment {
  return {
    id: comment.id,
    storyId: comment.storyId,
    message: comment.message,
    userId: comment.userId,
    parentId: comment.parentId || null,
    authorUsername: comment.authorUsername ?? "",
    likeCount: comment.likeCount ?? 0,
    likedByMe: comment.likedByMe ?? false,
    createdAt: new Date(comment.createdAt),
    updatedAt: new Date(comment.updatedAt),
    ...(comment.removed ? { removed: comment.removed } : {}),
    ...(comment.chapterId
      ? {
          chapterId: comment.chapterId,
          anchor: comment.anchor,
          paragraphIndex: comment.paragraphIndex ?? null,
          excerpt: comment.excerpt,
        }
      : {}),
  };
}

class StorySocialRepo {
  private request<T>(method: string, path: string, body?: unknown): Promise<T> {
    return request<T>(path, {
      method,
      body,
      auth: "required",
      label: "Story social request",
    });
  }

  // Anonymous readers get the public projection; a signed-in one sends their
  // token so the server can fill in likedByMe rather than defaulting it false.
  private publicRequest<T>(path: string): Promise<T> {
    return request<T>(path, {
      auth: "optional",
      label: "Public social request",
    });
  }

  private comment(comment: ApiComment): Comment {
    return toComment(comment);
  }

  /** Admin only; the server records the removed text in its audit log. */
  adminRemoveComment(commentId: string) {
    return this.request<void>("DELETE", `/v1/admin/comments/${commentId}`);
  }

  getMe(storyId: string) {
    return this.request<StorySocialMe>(
      "GET",
      `/v1/stories/${storyId}/social/me`,
    );
  }

  setLike(storyId: string, liked: boolean) {
    return this.request<StorySocialSummary>(
      liked ? "PUT" : "DELETE",
      `/v1/stories/${storyId}/likes/me`,
    );
  }

  createRating(storyId: string, rating: number) {
    return this.request<StorySocialSummary>(
      "POST",
      `/v1/stories/${storyId}/ratings`,
      { rating },
    );
  }

  async getComments(storyId: string): Promise<Comment[]> {
    const comments = await this.publicRequest<ApiComment[]>(
      `/v1/public/stories/${storyId}/comments`,
    );
    return comments.map((comment) => this.comment(comment));
  }

  async createComment(
    storyId: string,
    message: string,
    parentId?: string,
  ): Promise<Comment> {
    return this.comment(
      await this.request<ApiComment>(
        "POST",
        `/v1/stories/${storyId}/comments`,
        { message, parentId: parentId || "" },
      ),
    );
  }

  async updateComment(
    storyId: string,
    commentId: string,
    message: string,
  ): Promise<Comment> {
    return this.comment(
      await this.request<ApiComment>(
        "PATCH",
        `/v1/stories/${storyId}/comments/${commentId}`,
        { message },
      ),
    );
  }

  deleteComment(storyId: string, commentId: string) {
    return this.request<void>(
      "DELETE",
      `/v1/stories/${storyId}/comments/${commentId}`,
    );
  }

  async setCommentLike(
    storyId: string,
    commentId: string,
    liked: boolean,
  ): Promise<Comment> {
    return this.comment(
      await this.request<ApiComment>(
        liked ? "PUT" : "DELETE",
        `/v1/stories/${storyId}/comments/${commentId}/likes`,
      ),
    );
  }
}

export const storySocialRepo = new StorySocialRepo();
