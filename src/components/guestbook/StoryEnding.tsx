import { ReviewButton } from "@/components/reviews/ReviewEditor";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useInView } from "react-intersection-observer";
import { useAuthIdentity } from "@novelsync/platform-auth";
import { guestbookRepo, type Story } from "@novelsync/story-data-client";
import { useFollowedStories } from "@/hooks/queries/useFollowedStories";
import { rateLimitMessage } from "@/lib/rateLimitError";
import SignGuestbookForm from "./SignGuestbookForm";
import type { NoteExtras } from "./NoteOptions";

function FollowStory({ uid, id }: { uid: string; id: string }) {
  const { list, toggle } = useFollowedStories(uid);
  if (list.isError)
    return (
      <button onClick={() => list.refetch()}>Retry loading follows</button>
    );
  if (!list.data) return null;
  const following = list.data.some((item) => item.id === id);
  return (
    <button
      className="underline underline-offset-4"
      disabled={toggle.isPending}
      onClick={() => toggle.mutate({ id, follow: !following })}
    >
      {following ? "Following · Unfollow" : "Follow story"}
    </button>
  );
}

function ReaderNote({
  story,
  close,
}: {
  story: Story;
  close: (posted: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<{ draft: string; id: string } | null>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function submit(content: string, options: NoteExtras) {
    if (busy) return;
    const draft = JSON.stringify([
      content,
      options.story?.id,
      options.spoiler,
      options.kind,
    ]);
    if (request.current?.draft !== draft)
      request.current = { draft, id: crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      await guestbookRepo.createEntry(
        story.userId,
        content,
        options.story?.id,
        options.spoiler,
        request.current.id,
        options.kind,
      );
      void client.invalidateQueries({ queryKey: ["guestbook"] });
      close(true);
    } catch (err) {
      setError(
        rateLimitMessage(
          err,
          "Couldn’t post. Check your connection and guestbook access, then try again.",
        ),
      );
      setBusy(false);
      throw err;
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-label="Leave a note for the author"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close(false);
      }}
      className="m-auto w-[min(30rem,94vw)] max-h-[90dvh] overflow-y-auto overscroll-contain rounded-ns-lg bg-ns-bg text-left text-ns-ink backdrop:bg-black/50"
    >
      <div className="flex justify-between items-center px-5 py-3">
        <h2 className="font-heading text-xl">Author guestbook</h2>
        <button
          disabled={busy}
          className="text-sm underline"
          onClick={() => close(false)}
        >
          Cancel
        </button>
      </div>
      <SignGuestbookForm
        ownerId={story.userId}
        ownerUsername={story.author}
        initialStory={{
          id: story.id,
          title: story.title,
          author: story.author,
          cover: story.thumbnailUrl || story.coverImageUrl,
        }}
        onSubmit={submit}
        isLoading={busy}
      />
      {error && (
        <p role="alert" className="px-5 pb-4 text-ns-destructive">
          {error}
        </p>
      )}
    </dialog>
  );
}

export default function StoryEnding({ story }: { story: Story }) {
  const { uid } = useAuthIdentity();
  const location = useLocation();
  const { ref, inView } = useInView({ triggerOnce: true });
  const [open, setOpen] = useState(false);
  const [posted, setPosted] = useState(false);
  const counted = useRef(false);
  const access = useQuery({
    queryKey: ["guestbook-access", story.userId, uid],
    queryFn: () => guestbookRepo.access(story.userId),
    enabled: inView && !!uid,
    staleTime: 0,
  });
  const ongoing = story.completionStatus === "ongoing";
  const invite = ongoing ? "Send encouragement" : "Leave a note for the author";
  useEffect(() => {
    if (inView && !counted.current && (!uid || access.data?.canPost)) {
      counted.current = true;
      guestbookRepo.recordEvent("invitation");
    }
  }, [inView, uid, access.data?.canPost]);
  return (
    <div
      ref={ref}
      className="min-h-12 mt-3 flex flex-wrap items-center justify-center gap-5"
    >
      {inView && (
        <>
          {!uid ? (
            <Link
              className="underline underline-offset-4"
              to={`/sign-in?redirect=${encodeURIComponent(location.pathname + location.search)}`}
            >
              Sign in to {invite.toLowerCase()}
            </Link>
          ) : posted ? (
            <span role="status">
              Your note is in{" "}
              <Link className="underline" to={`/guestbook/${story.userId}`}>
                {story.author}’s guestbook
              </Link>
              .
            </span>
          ) : access.isError ? (
            <button onClick={() => access.refetch()}>
              Retry guestbook access
            </button>
          ) : (
            access.data?.canPost && (
              <button
                className="rounded-full border border-current px-5 py-2 font-semibold"
                onClick={() => setOpen(true)}
              >
                {invite}
              </button>
            )
          )}
          {!ongoing && <ReviewButton ownerId={story.userId} story={story} />}
          {ongoing && uid ? (
            <FollowStory uid={uid} id={story.id} />
          ) : (
            <Link
              className="underline underline-offset-4"
              to={`/profile/${story.userId}`}
            >
              More by {story.author}
            </Link>
          )}
          {open && (
            <ReaderNote
              story={story}
              close={(sent) => {
                setOpen(false);
                setPosted(sent);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
