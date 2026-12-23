import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuthIdentity } from "@novelsync/platform-auth";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  reviewRepo,
  guestbookRepo,
  StoryDataError,
  type Review,
  type ReviewStory,
} from "@novelsync/story-data-client";
import { StoryPicker } from "@/components/guestbook/NoteOptions";
import { toast } from "sonner";

const tags = [
  "Beautiful prose",
  "Slow burn",
  "Great characters",
  "Emotional",
  "Atmospheric",
  "Couldn't put it down",
];
const field =
  "block w-full mt-1.5 p-3 border border-ns-border rounded-ns bg-ns-surface text-ns-ink font-body text-base";
const action = "text-sm underline underline-offset-4 font-ui";

type Target = { ownerId: string; story?: ReviewStory };

export function ReviewButton({
  ownerId,
  story,
  existing,
}: { existing?: Review } & Target) {
  const { uid, loading } = useAuthIdentity();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  if (loading || uid === ownerId) return null;
  if (!uid)
    return (
      <Link
        className={action}
        to={`/sign-in?redirect=${encodeURIComponent(location.pathname + location.search)}`}
      >
        Sign in to write a review
      </Link>
    );
  return (
    <>
      <button type="button" className={action} onClick={() => setOpen(true)}>
        {existing ? "Edit review" : "Write a review"}
      </button>
      {open && (
        <EditorDialog
          key={uid}
          uid={uid}
          ownerId={ownerId}
          story={story}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function EditorDialog({
  ownerId,
  story,
  uid,
  close,
}: Target & { uid: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [book, select] = useState(story);
  const [busy, setBusy] = useState(false);
  const mine = useQuery({
    queryKey: ["reviews", "mine", book?.id, uid],
    enabled: !!book,
    queryFn: () => reviewRepo.list({ story: book!.id, reviewer: uid }),
    staleTime: 0,
  });
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      aria-label="Review editor"
      ref={dialog}
      className="m-auto rounded-ns-lg w-[min(36rem,94vw)] max-h-[90dvh] overflow-y-auto overscroll-contain bg-ns-bg text-ns-ink text-left p-5 sm:p-7 backdrop:bg-black/50 font-ui text-sm"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="flex items-center justify-between gap-4 mb-4">
        <h2 className="font-heading text-2xl break-words min-w-0">
          {book?.title ?? "Choose a story to review"}
        </h2>
        <button className={action} disabled={busy} onClick={close}>
          Cancel
        </button>
      </div>
      {!book ? (
        <StoryPicker ownOnly ownerId={ownerId} select={select} />
      ) : mine.isError ? (
        <button onClick={() => mine.refetch()}>
          Couldn’t load your review. Try again
        </button>
      ) : !mine.data || !mine.isFetchedAfterMount ? (
        <p>Loading your review…</p>
      ) : (
        <ReviewForm
          ownerId={ownerId}
          book={book}
          uid={uid}
          current={mine.data.items[0]}
          close={close}
          setBusy={setBusy}
        />
      )}
    </dialog>
  );
}

function ReviewForm({
  ownerId,
  book,
  uid,
  current,
  close,
  setBusy,
}: {
  ownerId: string;
  book: ReviewStory;
  uid: string;
  current?: Review;
  close: () => void;
  setBusy: (busy: boolean) => void;
}) {
  const client = useQueryClient();
  const access = useQuery({
    queryKey: ["guestbook-access", ownerId, uid],
    queryFn: () => guestbookRepo.access(ownerId),
    staleTime: 0,
  });
  const [headline, setHeadline] = useState(current?.headline ?? "");
  const [body, setBody] = useState(current?.body ?? "");
  const [selected, setSelected] = useState(current?.tags ?? []);
  const [progress, setProgress] = useState(current?.progress ?? "");
  const [spoiler, setSpoiler] = useState(current?.spoiler ?? false);
  const [share, setShare] = useState(current?.shared ?? false);
  const save = useMutation({
    mutationFn: () =>
      reviewRepo.save(
        book.id,
        {
          headline,
          body,
          tags: selected,
          progress,
          spoiler,
          share: share === (current?.shared ?? false) ? undefined : share,
        },
        current?.revision,
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["reviews"] });
      void client.invalidateQueries({ queryKey: ["guestbook"] });
      void client.invalidateQueries({
        queryKey: ["guestbook-settings", ownerId],
      });
      toast.success(current ? "Review updated" : "Review published");
      close();
    },
    onSettled: () => setBusy(false),
  });
  const status = save.error instanceof StoryDataError ? save.error.status : 0;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!save.isPending) {
          setBusy(true);
          save.mutate();
        }
      }}
    >
      <fieldset disabled={save.isPending} className="space-y-4 min-w-0">
        <p className="text-ns-ink-secondary">
          Your review will be public on this story and your profile. Readers can
          reply in one shared discussion.
        </p>
        <label className="block">
          Headline
          <input
            className={field}
            required
            maxLength={140}
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
          />
        </label>
        <label className="block">
          Your review
          <textarea
            rows={6}
            className={field}
            required
            maxLength={5000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="What stayed with you, and who would enjoy this story?"
          />
        </label>
        <div className="flex justify-between gap-2 text-xs">
          <label className="flex gap-2 items-center">
            <input
              type="checkbox"
              checked={spoiler}
              onChange={(e) => setSpoiler(e.target.checked)}
            />
            Hide headline and review as a spoiler
          </label>
          <span>{body.length}/5000</span>
        </div>
        <fieldset>
          <legend className="mb-2">Describe the story (up to five)</legend>
          <div className="flex flex-wrap gap-2">
            {[...new Set([...tags, ...selected])].map((tag) => (
              <button
                type="button"
                key={tag}
                aria-pressed={selected.includes(tag)}
                disabled={!selected.includes(tag) && selected.length >= 5}
                className="border border-ns-border rounded-full px-3 py-1 text-xs aria-pressed:border-ns-accent aria-pressed:text-ns-accent aria-pressed:bg-ns-accent-subtle disabled:opacity-50"
                onClick={() =>
                  setSelected(
                    selected.includes(tag)
                      ? selected.filter((t) => t !== tag)
                      : [...selected, tag],
                  )
                }
              >
                {tag}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="block">
          Reading progress (optional)
          <input
            className={field}
            maxLength={80}
            placeholder="For example, Chapter 8 or Finished"
            value={progress}
            onChange={(e) => setProgress(e.target.value)}
          />
        </label>
        {current?.shared || share || access.data?.canPost ? (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={share}
              onChange={(e) => setShare(e.target.checked)}
            />
            Share on {book.author}’s guestbook
          </label>
        ) : (
          access.isFetched && (
            <p className="text-ns-ink-secondary">
              Guestbook sharing is unavailable. You can still publish your
              review.
            </p>
          )
        )}
        {save.isError && (
          <p role="alert" className="text-ns-destructive">
            {status === 409
              ? "This review changed elsewhere. Copy your draft and reopen the editor."
              : share && (status === 403 || status === 429)
                ? "Guestbook sharing failed. Uncheck sharing to publish your review."
                : "Couldn’t save your review. Please try again."}
          </p>
        )}
        <button
          disabled={!headline.trim() || !body.trim()}
          className="bg-ns-accent px-5 py-2.5 rounded-full text-white font-semibold disabled:opacity-50"
        >
          {save.isPending
            ? "Saving…"
            : current
              ? "Save review"
              : "Publish review"}
        </button>
      </fieldset>
    </form>
  );
}
