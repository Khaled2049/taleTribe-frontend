import type {
  ExportedMessageRepository,
  ExportedMessageRepositoryItem,
  ThreadHistoryAdapter,
  ThreadMessage,
} from "@assistant-ui/react";
import {
  assistantThreadRepo,
  type AssistantMessage,
  type AssistantMessageStatus,
  type AssistantThread,
  type AssistantThreadPage,
  type AssistantMessagePage,
  type AssistantCheckpoint,
  type CheckpointItem,
  type RewindResult,
} from "@novelsync/story-data-client";
import type { EditMode } from "@novelsync/assistant-contracts";

const STORAGE_VERSION = 1;
const PAGE_SIZE = 100;
const MAX_PAGES = 100;
/** story-data's title for a thread nobody has named yet. */
export const DEFAULT_THREAD_TITLE = "New conversation";
const MAX_TITLE_LENGTH = 60;

export type ThreadRepository = {
  listThreads(
    storyId: string,
    cursor?: string,
    limit?: number,
  ): Promise<AssistantThreadPage>;
  createThread(
    storyId: string,
    title?: string,
    model?: string | null,
    planMode?: boolean,
  ): Promise<AssistantThread>;
  listMessages(
    storyId: string,
    threadId: string,
    cursor?: string,
    limit?: number,
  ): Promise<AssistantMessagePage>;
  appendMessage(
    storyId: string,
    threadId: string,
    input: {
      role: "user" | "assistant";
      parts: unknown[];
      status?: AssistantMessageStatus;
      metadata?: Record<string, unknown>;
      idempotencyKey: string;
      runId?: string;
    },
  ): Promise<AssistantMessage>;
  updateMessage(
    storyId: string,
    threadId: string,
    message: AssistantMessage,
    patch: {
      parts: unknown[];
      status: AssistantMessageStatus;
      metadata?: Record<string, unknown>;
    },
  ): Promise<AssistantMessage>;
  updateThread(
    storyId: string,
    thread: AssistantThread,
    patch: {
      title?: string;
      archived?: boolean;
      model?: string;
      planMode?: boolean;
      editMode?: "ask" | "auto" | "read_only";
    },
  ): Promise<AssistantThread>;
  getThread(storyId: string, threadId: string): Promise<AssistantThread>;
  listCheckpoints(
    storyId: string,
    threadId: string,
  ): Promise<AssistantCheckpoint[]>;
  createCheckpoint(
    storyId: string,
    threadId: string,
    input: { messageKey: string; approvalId: string; items: CheckpointItem[] },
  ): Promise<AssistantCheckpoint>;
  markRewound(
    storyId: string,
    threadId: string,
    checkpointId: string,
    results: RewindResult[],
  ): Promise<AssistantCheckpoint>;
  truncateThread(
    storyId: string,
    threadId: string,
    fromMessageKey: string,
  ): Promise<AssistantThread>;
};

export type ConversationTarget =
  | { mode: "latest" }
  | { mode: "new"; nonce: number }
  // `reload` remounts the same thread, e.g. after its tail was cut.
  | { mode: "thread"; threadId: string; reload?: number };

export function conversationKey(target: ConversationTarget): string {
  switch (target.mode) {
    case "new":
      return `new:${target.nonce}`;
    case "thread":
      return `thread:${target.threadId}${target.reload ? `:${target.reload}` : ""}`;
    default:
      return "latest";
  }
}

export function titleFromMessage(text: string): string | null {
  const firstLine = text.split("\n").find((line) => line.trim()) ?? "";
  const collapsed = firstLine.replace(/\s+/g, " ").trim();
  if (!collapsed) return null;
  if (collapsed.length <= MAX_TITLE_LENGTH) return collapsed;
  const clipped = collapsed.slice(0, MAX_TITLE_LENGTH);
  const lastSpace = clipped.lastIndexOf(" ");
  return `${(lastSpace > 20 ? clipped.slice(0, lastSpace) : clipped).trimEnd()}...`;
}

function userText(parts: unknown[]): string {
  return parts
    .map((part) =>
      part &&
      typeof part === "object" &&
      (part as { type?: string }).type === "text"
        ? ((part as { text?: string }).text ?? "")
        : "",
    )
    .filter(Boolean)
    .join(" ");
}

type StoredAssistantUI = {
  version: number;
  localMessageId: string;
  parentId: string | null;
  createdAt: string;
  metadata: ThreadMessage["metadata"];
  attachments?: ThreadMessage["attachments"];
  status?: ThreadMessage["status"];
  runConfig?: ExportedMessageRepositoryItem["runConfig"];
};

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function storedUI(message: AssistantMessage): StoredAssistantUI | null {
  const value = record(message.metadata.assistantUi);
  if (
    !value ||
    value.version !== STORAGE_VERSION ||
    typeof value.localMessageId !== "string" ||
    (value.parentId !== null && typeof value.parentId !== "string") ||
    typeof value.createdAt !== "string"
  ) {
    return null;
  }
  return value as StoredAssistantUI;
}

function defaultMetadata(
  role: "user" | "assistant",
): ThreadMessage["metadata"] {
  if (role === "user") return { custom: {} };
  return {
    unstable_state: null,
    unstable_annotations: [],
    unstable_data: [],
    steps: [],
    custom: {},
  };
}

function defaultStatus(message: AssistantMessage): ThreadMessage["status"] {
  switch (message.status) {
    case "requires_action":
      return { type: "requires-action", reason: "tool-calls" };
    case "cancelled":
      return { type: "incomplete", reason: "cancelled" };
    case "failed":
      return { type: "incomplete", reason: "error" };
    case "incomplete":
      return { type: "incomplete", reason: "other" };
    default:
      return { type: "complete", reason: "unknown" };
  }
}

function toRepositoryItem(
  message: AssistantMessage,
): ExportedMessageRepositoryItem {
  const stored = storedUI(message);
  const common = {
    id: stored?.localMessageId ?? message.id,
    createdAt: stored ? new Date(stored.createdAt) : message.createdAt,
    content: message.parts as ThreadMessage["content"],
    metadata: stored?.metadata ?? defaultMetadata(message.role),
  };
  const hydrated: ThreadMessage =
    message.role === "user"
      ? ({
          ...common,
          role: "user",
          attachments: stored?.attachments ?? [],
        } as ThreadMessage)
      : ({
          ...common,
          role: "assistant",
          status: stored?.status ?? defaultStatus(message),
        } as ThreadMessage);
  return {
    message: hydrated,
    parentId: stored?.parentId ?? null,
    runConfig: stored?.runConfig,
  };
}

function databaseStatus(message: ThreadMessage): AssistantMessageStatus {
  if (message.role !== "assistant" || !message.status) return "complete";
  if (message.status.type === "requires-action") return "requires_action";
  if (message.status.type === "complete") return "complete";
  if (message.status.type === "running") return "incomplete";
  if (message.status.reason === "cancelled") return "cancelled";
  if (message.status.reason === "error") return "failed";
  return "incomplete";
}

function runId(message: ThreadMessage): string | undefined {
  const novelsync = record(message.metadata.custom?.novelsync);
  return typeof novelsync?.runId === "string" ? novelsync.runId : undefined;
}

function serialize(item: ExportedMessageRepositoryItem) {
  const message = item.message;
  const assistantUi: StoredAssistantUI = {
    version: STORAGE_VERSION,
    localMessageId: message.id,
    parentId: item.parentId,
    createdAt: message.createdAt.toISOString(),
    metadata: message.metadata,
    attachments: message.attachments,
    status: message.status,
    runConfig: item.runConfig,
  };
  return {
    role: message.role as "user" | "assistant",
    parts: [...message.content] as unknown[],
    status: databaseStatus(message),
    metadata: { assistantUi },
    idempotencyKey: message.id,
    runId: runId(message),
  };
}

export class AssistantThreadSession {
  private existing: Promise<AssistantThread | null> | null = null;
  private creating: Promise<AssistantThread> | null = null;
  private thread: AssistantThread | null = null;
  // Chosen before the thread exists; written when the first send creates it.
  private pendingModel: string | null = null;
  private pendingPlanMode = false;
  private pendingEditMode: EditMode = "ask";
  // Settings writes share the thread's If-Match, so they run one at a time.
  private settingsWrite: Promise<unknown> = Promise.resolve();

  constructor(
    readonly storyId: string,
    private readonly repository: ThreadRepository = assistantThreadRepo,
    private readonly target: ConversationTarget = { mode: "latest" },
  ) {}

  async loadExisting(): Promise<AssistantThread | null> {
    if (!this.existing) {
      this.existing = this.resolve().then((thread) => (this.thread = thread));
    }
    return this.existing;
  }

  private async resolve(): Promise<AssistantThread | null> {
    if (this.target.mode === "new") return null;
    if (this.target.mode === "thread") {
      try {
        return await this.repository.getThread(
          this.storyId,
          this.target.threadId,
        );
      } catch {
        return null;
      }
    }
    const page = await this.repository.listThreads(
      this.storyId,
      undefined,
      PAGE_SIZE,
    );
    return page.threads.find((thread) => !thread.archivedAt) ?? null;
  }

  async listThreads(): Promise<AssistantThread[]> {
    const page = await this.repository.listThreads(
      this.storyId,
      undefined,
      PAGE_SIZE,
    );
    return page.threads.filter((thread) => !thread.archivedAt);
  }

  async archive(thread: AssistantThread): Promise<void> {
    await this.repository.updateThread(this.storyId, thread, {
      archived: true,
    });
  }

  current(): AssistantThread | null {
    return this.thread;
  }

  async ensureThread(): Promise<AssistantThread> {
    const existing = this.thread ?? (await this.loadExisting());
    if (existing) return existing;
    // The first prompt and the run request both need a thread at once.
    this.creating ??= this.createThread().finally(() => {
      this.creating = null;
    });
    return this.creating;
  }

  private async createThread(): Promise<AssistantThread> {
    this.thread =
      this.pendingModel || this.pendingPlanMode
        ? await this.repository.createThread(
            this.storyId,
            undefined,
            this.pendingModel,
            this.pendingPlanMode || undefined,
          )
        : await this.repository.createThread(this.storyId);
    this.existing = Promise.resolve(this.thread);
    if (this.pendingEditMode !== "ask") {
      // Rare enough (a mode picked before the first message) to cost a patch.
      await this.setEditMode(this.pendingEditMode).catch(() => undefined);
    }
    return this.thread;
  }

  /** Run one settings write after the last, so it sends the revision that one left. */
  private serialize(write: () => Promise<void>): Promise<void> {
    const run = this.settingsWrite.then(write);
    this.settingsWrite = run.catch(() => undefined);
    return run;
  }

  /** The edit mode as saved, for showing after a write fails. */
  savedEditMode(): EditMode {
    return this.thread ? (this.thread.editMode ?? "ask") : this.pendingEditMode;
  }

  /** Save how much the assistant may change in this thread without asking. */
  setEditMode(mode: EditMode): Promise<void> {
    return this.serialize(async () => {
      const thread = this.thread ?? (await this.loadExisting());
      if (!thread) {
        this.pendingEditMode = mode;
        return;
      }
      if ((thread.editMode ?? "ask") === mode) return;
      const updated = await this.repository.updateThread(this.storyId, thread, {
        editMode: mode,
      });
      this.thread = updated;
      this.existing = Promise.resolve(updated);
    });
  }

  /** Save the writer's model choice on the thread; null means the default. */
  setModel(model: string | null): Promise<void> {
    return this.serialize(async () => {
      const thread = this.thread ?? (await this.loadExisting());
      if (!thread) {
        this.pendingModel = model;
        return;
      }
      if ((thread.model ?? null) === model) return;
      const updated = await this.repository.updateThread(this.storyId, thread, {
        model: model ?? "",
      });
      this.thread = updated;
      this.existing = Promise.resolve(updated);
    });
  }

  /** Save whether this thread plans before it drafts. */
  setPlanMode(on: boolean): Promise<void> {
    return this.serialize(async () => {
      const thread = this.thread ?? (await this.loadExisting());
      if (!thread) {
        this.pendingPlanMode = on;
        return;
      }
      if (Boolean(thread.planMode) === on) return;
      const updated = await this.repository.updateThread(this.storyId, thread, {
        planMode: on,
      });
      this.thread = updated;
      this.existing = Promise.resolve(updated);
    });
  }

  async checkpoints(): Promise<AssistantCheckpoint[]> {
    const thread = this.thread ?? (await this.loadExisting());
    if (!thread) return [];
    return this.repository.listCheckpoints(this.storyId, thread.id);
  }

  async recordCheckpoint(input: {
    messageKey: string;
    approvalId: string;
    items: CheckpointItem[];
  }): Promise<AssistantCheckpoint> {
    const thread = await this.ensureThread();
    return this.repository.createCheckpoint(this.storyId, thread.id, input);
  }

  async markRewound(
    checkpoint: AssistantCheckpoint,
    results: RewindResult[],
  ): Promise<void> {
    await this.repository.markRewound(
      this.storyId,
      checkpoint.threadId,
      checkpoint.id,
      results,
    );
  }

  /** Delete the message with this key and everything after it. */
  async truncateFrom(messageKey: string): Promise<AssistantThread> {
    const thread = await this.ensureThread();
    const updated = await this.repository.truncateThread(
      this.storyId,
      thread.id,
      messageKey,
    );
    this.thread = updated;
    this.existing = Promise.resolve(updated);
    return updated;
  }

  async threadId(): Promise<string> {
    return (await this.ensureThread()).id;
  }

  private async nameThread(
    thread: AssistantThread,
    text: string,
  ): Promise<void> {
    if (thread.title !== DEFAULT_THREAD_TITLE) return;
    const title = titleFromMessage(text);
    if (!title) return;
    await this.serialize(async () => {
      const latest = this.thread ?? thread;
      const renamed = await this.repository.updateThread(this.storyId, latest, {
        title,
      });
      this.thread = renamed;
      this.existing = Promise.resolve(renamed);
    }).catch(() => undefined);
  }

  /** Every stored message of the thread, in sequence order, across reply branches. */
  private async allMessages(
    thread: AssistantThread,
  ): Promise<AssistantMessage[]> {
    const messages: AssistantMessage[] = [];
    let cursor: string | undefined;
    for (let pageNumber = 0; pageNumber < MAX_PAGES; pageNumber += 1) {
      const page = await this.repository.listMessages(
        this.storyId,
        thread.id,
        cursor,
        PAGE_SIZE,
      );
      messages.push(...page.messages);
      if (!page.nextCursor) return messages;
      cursor = page.nextCursor;
    }
    throw new Error("Assistant history exceeded the pagination safety limit.");
  }

  /**
   * The keys of the stored message with this key and of every later one, on
   * any reply branch: exactly the messages `truncateFrom` deletes.
   */
  async messageKeysFrom(messageKey: string): Promise<string[]> {
    const thread = this.thread ?? (await this.loadExisting());
    if (!thread) return [];
    const keys = (await this.allMessages(thread))
      .sort((a, b) => a.sequence - b.sequence)
      .map((message) => message.idempotencyKey);
    const start = keys.indexOf(messageKey);
    return start < 0 ? [] : keys.slice(start);
  }

  history(): ThreadHistoryAdapter {
    // The runtime orders writes per message, but a fast reply can otherwise
    // reach storage before its prompt. Keep turns in order across message IDs.
    let pending = Promise.resolve();
    const enqueue = (write: () => Promise<void>) => {
      const result = pending.then(write);
      pending = result.catch(() => undefined);
      return result;
    };
    const persisted = new Map<string, AssistantMessage>();
    const loadAll = (thread: AssistantThread) => this.allMessages(thread);

    const findPersisted = async (
      localMessageId: string,
    ): Promise<AssistantMessage | undefined> => {
      const known = persisted.get(localMessageId);
      if (known) return known;
      const thread = await this.loadExisting();
      if (!thread) return undefined;
      const messages = await loadAll(thread);
      for (const message of messages) {
        const localId = storedUI(message)?.localMessageId ?? message.id;
        persisted.set(localId, message);
      }
      return persisted.get(localMessageId);
    };

    return {
      load: async (): Promise<ExportedMessageRepository> => {
        const thread = await this.loadExisting();
        if (!thread) return { messages: [] };
        const messages = await loadAll(thread);
        const items = messages.map((message) => {
          const item = toRepositoryItem(message);
          persisted.set(item.message.id, message);
          return item;
        });
        // A late parent must not hide its reply. Keep the latest branch tip.
        const parents = new Set(items.map((item) => item.parentId));
        const head = [...items]
          .reverse()
          .find((item) => !parents.has(item.message.id));
        return {
          headId: head?.message.id ?? null,
          messages: items,
        };
      },
      append: (item) =>
        enqueue(async () => {
          if (item.message.role === "system") return;
          const thread = await this.ensureThread();
          const serialized = serialize(item);
          const message = await this.repository.appendMessage(
            this.storyId,
            thread.id,
            serialized,
          );
          persisted.set(item.message.id, message);
          if (item.message.role === "user") {
            await this.nameThread(thread, userText(serialized.parts));
          }
        }),
      update: (item) =>
        enqueue(async () => {
          if (item.message.role !== "assistant") return;
          const thread = await this.ensureThread();
          const current = await findPersisted(item.message.id);
          if (!current) {
            const created = await this.repository.appendMessage(
              this.storyId,
              thread.id,
              serialize(item),
            );
            persisted.set(item.message.id, created);
            return;
          }
          const serialized = serialize(item);
          const updated = await this.repository.updateMessage(
            this.storyId,
            thread.id,
            current,
            {
              parts: serialized.parts,
              status: serialized.status,
              metadata: serialized.metadata,
            },
          );
          persisted.set(item.message.id, updated);
        }),
    };
  }
}
