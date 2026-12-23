import { request } from "../request.js";

export interface ReviewStory {
  id: string;
  title: string;
  author: string;
  cover?: string;
}
export interface ReviewDraft {
  headline: string;
  body: string;
  tags: string[];
  spoiler: boolean;
  progress: string;
  share?: boolean;
}
export interface Review extends Omit<ReviewDraft, "share"> {
  id: string;
  story: ReviewStory;
  ownerId: string;
  reviewerId: string;
  username: string;
  createdAt: string;
  revision: number;
  shared: boolean;
  replyCount: number;
}
export interface ReviewReply {
  id: string;
  authorId: string;
  username: string;
  body: string;
  createdAt: string;
}
type Page<T> = { items: T[]; nextCursor?: string };
export const reviewRepo = {
  list(filters: { story?: string; reviewer?: string }, cursor?: string) {
    const params = new URLSearchParams(filters);
    if (cursor) params.set("cursor", cursor);
    return request<Page<Review>>(`/v1/reviews?${params}`);
  },
  save(storyId: string, body: ReviewDraft, revision?: number) {
    return request<void>(`/v1/reviews/story/${storyId}`, {
      method: revision ? "PUT" : "POST",
      auth: "required",
      revision,
      body,
    });
  },
  replies(id: string, cursor?: string) {
    return request<Page<ReviewReply>>(
      `/v1/reviews/${id}/replies` +
        (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""),
    );
  },
  reply(id: string, body: string) {
    return request<void>(`/v1/reviews/${id}/replies`, {
      method: "POST",
      auth: "required",
      body: { body },
    });
  },
  remove(review: Review, replyId?: string, admin = false) {
    return request<void>(
      `/v1/${admin ? "admin/" : ""}reviews/${review.id}` +
        (replyId ? "/replies/" + replyId : ""),
      {
        method: "DELETE",
        auth: "required",
        devAdmin: admin,
        revision: replyId ? undefined : review.revision,
      },
    );
  },
};
