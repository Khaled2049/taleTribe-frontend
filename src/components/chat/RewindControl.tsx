import { useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useAuiState } from "@assistant-ui/react";
import { History, LoaderCircle } from "lucide-react";
import type { AssistantCheckpoint } from "@novelsync/story-data-client";
import { checkpointsFrom } from "./checkpointRewind";

export type RewindRequest = {
  messageKey: string;
  messageKeys: string[];
  /** Set to cut the thread back and put this prompt back in the composer. */
  retry?: { messageKey: string; text: string };
};

const KIND_NOUN = {
  chapter: "chapter text",
  character: "character",
  place: "place",
  plot: "plot line",
  event: "plot event",
  memory: "memory entry",
} as const;

function userText(content: readonly unknown[]): string {
  return content
    .map((part) =>
      part && typeof part === "object" && "text" in part
        ? String((part as { text: unknown }).text)
        : "",
    )
    .join("")
    .trim();
}

/** "Rewind" on an assistant message: undo its changes and every later turn's. */
export function RewindControl({
  checkpoints,
  rewind,
}: {
  checkpoints: AssistantCheckpoint[];
  rewind: (request: RewindRequest) => Promise<void>;
}) {
  const messageKey = useAuiState((state) => state.message.id);
  const messages = useAuiState((state) => state.thread.messages);
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState(false);
  const [busy, setBusy] = useState(false);
  const messageKeys = useMemo(() => messages.map((m) => m.id), [messages]);
  const pending = useMemo(
    () => checkpointsFrom(checkpoints, messageKeys, messageKey),
    [checkpoints, messageKey, messageKeys],
  );
  // The writer's message this reply answered, for "rewind and retry".
  const prompt = useMemo(() => {
    const index = messages.findIndex((m) => m.id === messageKey);
    for (let i = index - 1; i >= 0; i -= 1) {
      if (messages[i].role === "user")
        return {
          messageKey: messages[i].id,
          text: userText(messages[i].content),
        };
    }
    return null;
  }, [messageKey, messages]);
  if (pending.length === 0) return null;
  const items = pending.flatMap((checkpoint) => checkpoint.items);
  const later = pending.some((c) => c.messageKey !== messageKey);

  const confirm = async () => {
    setBusy(true);
    try {
      await rewind({
        messageKey,
        messageKeys,
        retry: retry && prompt ? prompt : undefined,
      });
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          aria-label="Rewind this turn's changes"
          title="Rewind this turn's changes"
          data-cy="assistant-rewind"
          className="rounded-ns p-1.5 text-ns-ink-muted hover:bg-ns-surface-hover hover:text-ns-ink"
        >
          <History className="h-3.5 w-3.5" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(28rem,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-ns-lg border border-ns-border bg-ns-elevated p-5 shadow-ns-lg">
          <Dialog.Title className="font-heading text-lg font-semibold text-ns-ink">
            Rewind {items.length === 1 ? "this change" : "these changes"}?
          </Dialog.Title>
          <Dialog.Description className="mt-1 font-ui text-xs leading-5 text-ns-ink-secondary">
            {later
              ? "This undoes what this reply changed and what later replies changed, newest first."
              : "This undoes what this reply changed."}{" "}
            Anything you edited since is left as it is.
          </Dialog.Description>
          <ul className="mt-3 max-h-48 space-y-1 overflow-y-auto font-ui text-xs text-ns-ink">
            {items.map((item, index) => (
              <li key={index}>
                {item.op === "create" ? "Remove" : "Restore"}{" "}
                {KIND_NOUN[item.kind]} <strong>{item.label}</strong>
              </li>
            ))}
          </ul>
          {prompt && (
            <label className="mt-4 flex items-start gap-2 font-ui text-xs text-ns-ink-secondary">
              <input
                type="checkbox"
                checked={retry}
                onChange={(e) => setRetry(e.target.checked)}
                className="mt-0.5"
              />
              Also take this turn back: remove your message and everything after
              it from the chat, and put your message back in the box.
            </label>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <Dialog.Close
              disabled={busy}
              className="rounded-ns px-3 py-2 font-ui text-xs text-ns-ink-secondary hover:bg-ns-surface-hover"
            >
              Cancel
            </Dialog.Close>
            <button
              type="button"
              disabled={busy}
              data-cy="assistant-rewind-confirm"
              onClick={() => void confirm()}
              className="inline-flex items-center gap-1.5 rounded-ns bg-ns-accent px-3 py-2 font-ui text-xs font-semibold text-white hover:bg-ns-accent-hover disabled:opacity-50"
            >
              {busy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" />}
              Rewind
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
