import { request } from "../request.js";
import type { IGuestbookEntry } from "../types/IGuestbookEntry.js";
import type { IGuestbookReply } from "../types/IGuestbookReply.js";

type Vote = "up" | "down" | null;
type WireReply = IGuestbookReply & { createdAt: string; updatedAt: string };
export type GuestbookReplyPage = {
  replies: IGuestbookReply[];
  nextCursor?: string;
  totalCount: number;
};
const REPLY_THREADS_PER_PAGE = 20;
export type GuestbookSettings = {
  welcome: string;
  feedback: string[];
  introduction: string;
  story?: IGuestbookEntry["story"];
  pinnedId?: string;
};
type EntryPage = {
  pinned?: IGuestbookEntry & { createdAt: string };
  entries: IGuestbookEntry[];
  nextCursor?: string;
  totalCount?: number;
  viewerBlocked?: boolean;
};

class GuestbookRepo {
  private request<T>(
    method: string,
    path: string,
    body?: unknown,
    required = false,
  ): Promise<T> {
    return request<T>(path, {
      method,
      body,
      auth: required ? "required" : "optional",
      label: "Guestbook request",
    });
  }
  private entry(x: IGuestbookEntry & { createdAt: string }): IGuestbookEntry {
    return {
      ...x,
      createdAt: new Date(x.createdAt),
      userVote: x.userVote || null,
    };
  }
  private reply(
    x: IGuestbookReply & { createdAt: string; updatedAt: string },
  ): IGuestbookReply {
    return {
      ...x,
      createdAt: new Date(x.createdAt),
      updatedAt: new Date(x.updatedAt),
      userVote: x.userVote || null,
    };
  }
  settings(ownerId: string) {
    return this.request<GuestbookSettings>(
      "GET",
      `/v1/public/guestbooks/${ownerId}/settings`,
    );
  }
  saveSettings(
    ownerId: string,
    { welcome, feedback, story, introduction }: GuestbookSettings,
  ) {
    return this.request<void>(
      "PUT",
      `/v1/guestbooks/${ownerId}/settings`,
      { welcome, feedback, storyId: story?.id, introduction },
      true,
    );
  }
  setPin(ownerId: string, id: string, pin: boolean) {
    return this.request<void>(
      pin ? "PUT" : "DELETE",
      `/v1/guestbooks/${ownerId}/entries/${id}/pin`,
      undefined,
      true,
    );
  }
  async listEntries(
    ownerId: string,
    cursor?: string,
    kind?: "appreciation" | "question" | "review",
  ): Promise<{
    pinnedId?: string;
    entries: IGuestbookEntry[];
    nextCursor?: string;
    totalCount?: number;
    viewerBlocked?: boolean;
  }> {
    const params = new URLSearchParams({ limit: "10" });
    if (kind) params.set("kind", kind);
    if (cursor) params.set("cursor", cursor);
    const page = await this.request<EntryPage>(
      "GET",
      `/v1/public/guestbooks/${ownerId}/entries?${params}`,
    );
    const entries = page.entries.map((x) => this.entry(x as never));
    const pin = page.pinned;
    return {
      pinnedId: pin?.id,
      entries: pin
        ? [this.entry(pin), ...entries.filter((e) => e.id !== pin.id)]
        : entries,
      nextCursor: page.nextCursor,
      totalCount: page.totalCount,
      viewerBlocked: page.viewerBlocked,
    };
  }
  async listWall(
    filter: "all" | "following" | "mine" | "community",
    cursor?: string,
    kind?: IGuestbookEntry["kind"],
  ): Promise<{ entries: IGuestbookEntry[]; nextCursor?: string }> {
    const params = new URLSearchParams({ limit: "10", filter });
    if (kind) params.set("kind", kind);
    if (cursor) params.set("cursor", cursor);
    const page = await this.request<EntryPage>(
      "GET",
      `/v1/me/wall?${params}`,
      undefined,
      true,
    );
    return {
      entries: page.entries.map((x) => this.entry(x as never)),
      nextCursor: page.nextCursor,
    };
  }
  async listReplies(
    ownerId: string,
    entryId: string,
  ): Promise<IGuestbookReply[]> {
    const x = await this.request<
      (IGuestbookReply & { createdAt: string; updatedAt: string })[]
    >("GET", `/v1/public/guestbooks/${ownerId}/entries/${entryId}/replies`);
    return x.map((r) => this.reply(r));
  }
  /**
   * A page of top-level replies with all of their descendants. A story-data
   * that predates paging ignores `limit` and answers with the whole thread
   * as a bare array, which is a complete, final page.
   */
  async listReplyPage(
    ownerId: string,
    entryId: string,
    cursor?: string,
  ): Promise<GuestbookReplyPage> {
    const params = new URLSearchParams({
      limit: String(REPLY_THREADS_PER_PAGE),
    });
    if (cursor) params.set("cursor", cursor);
    const x = await this.request<
      | WireReply[]
      | { replies: WireReply[]; nextCursor?: string; totalCount: number }
    >(
      "GET",
      `/v1/public/guestbooks/${ownerId}/entries/${entryId}/replies?${params}`,
    );
    if (Array.isArray(x))
      return { replies: x.map((r) => this.reply(r)), totalCount: x.length };
    return {
      replies: x.replies.map((r) => this.reply(r)),
      nextCursor: x.nextCursor || undefined,
      totalCount: x.totalCount,
    };
  }
  listBlocks() {
    return this.request<{ userId: string; username: string }[]>(
      "GET",
      "/v1/guestbooks/me/blocks",
      undefined,
      true,
    );
  }
  setBlock(userId: string, blocked: boolean) {
    return this.request<void>(
      blocked ? "PUT" : "DELETE",
      `/v1/guestbooks/me/blocks/${encodeURIComponent(userId)}`,
      undefined,
      true,
    );
  }
  access(ownerId: string) {
    return this.request<{ canPost: boolean }>(
      "GET",
      `/v1/guestbooks/${ownerId}/access`,
      undefined,
      true,
    );
  }
  setThanks(ownerId: string, id: string, thanked: boolean) {
    return this.request<void>(
      thanked ? "PUT" : "DELETE",
      `/v1/guestbooks/${ownerId}/entries/${id}/thanks`,
      undefined,
      true,
    );
  }
  react(owner: string, id: string, reaction: string) {
    return this.request<void>(
      "PUT",
      `/v1/guestbooks/${owner}/entries/${id}/reaction`,
      { reaction },
      true,
    );
  }
  withdraw(owner: string, id: string) {
    return this.request<void>(
      "DELETE",
      `/v1/guestbooks/${owner}/entries/${id}/community`,
      undefined,
      true,
    );
  }
  recordEvent(
    event: "invitation" | "story-open" | "continue" | "report-click",
  ) {
    // Anonymous, best-effort aggregate counts must never interrupt reading.
    void request<void>(`/v1/public/guestbooks/events/${event}`, {
      method: "POST",
    }).catch(() => {});
  }
  createEntry(
    ownerId: string,
    content: string,
    storyId?: string,
    spoiler?: boolean,
    readerRequestId?: string,
    kind?: IGuestbookEntry["kind"],
    extra?: IGuestbookEntry["discovery"],
  ) {
    return this.request<IGuestbookEntry & { createdAt: string }>(
      "POST",
      `/v1/guestbooks/${ownerId}/entries`,
      {
        content,
        storyId,
        spoiler,
        readerRequestId,
        kind,
        discovery: extra && {
          community: extra.community,
          chapterId: extra.chapter?.id,
          quote: extra.chapter?.quote,
          clubId: extra.club?.id,
          books: extra.books?.map((book) => book.id),
          stamp: extra.stamp,
          signature: extra.signature,
        },
      },
      true,
    ).then((x) => this.entry(x));
  }
  deleteEntry(ownerId: string, entryId: string) {
    return this.request<void>(
      "DELETE",
      `/v1/guestbooks/${ownerId}/entries/${entryId}`,
      undefined,
      true,
    );
  }
  createReply(
    ownerId: string,
    entryId: string,
    content: string,
    parentId: string | null,
  ) {
    return this.request<
      IGuestbookReply & { createdAt: string; updatedAt: string }
    >(
      "POST",
      `/v1/guestbooks/${ownerId}/entries/${entryId}/replies`,
      { content, parentId: parentId || "" },
      true,
    ).then((x) => this.reply(x));
  }
  updateReply(
    ownerId: string,
    entryId: string,
    replyId: string,
    content: string,
  ) {
    return this.request<
      IGuestbookReply & { createdAt: string; updatedAt: string }
    >(
      "PATCH",
      `/v1/guestbooks/${ownerId}/entries/${entryId}/replies/${replyId}`,
      { content },
      true,
    ).then((x) => this.reply(x));
  }
  deleteReply(ownerId: string, entryId: string, replyId: string) {
    return this.request<void>(
      "DELETE",
      `/v1/guestbooks/${ownerId}/entries/${entryId}/replies/${replyId}`,
      undefined,
      true,
    );
  }
  voteEntry(ownerId: string, entryId: string, vote: Vote) {
    return this.request<void>(
      "PUT",
      `/v1/guestbooks/${ownerId}/entries/${entryId}/votes`,
      { vote: vote || "" },
      true,
    );
  }
  voteReply(ownerId: string, entryId: string, replyId: string, vote: Vote) {
    return this.request<void>(
      "PUT",
      `/v1/guestbooks/${ownerId}/entries/${entryId}/replies/${replyId}/votes`,
      { vote: vote || "" },
      true,
    );
  }
}
export const guestbookRepo = new GuestbookRepo();
