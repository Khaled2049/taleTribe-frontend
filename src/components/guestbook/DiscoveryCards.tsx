import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuthIdentity } from "@novelsync/platform-auth";
import {
  guestbookRepo,
  readingHistoryRepo,
  type IGuestbookEntry,
  type ReviewStory,
} from "@novelsync/story-data-client";
import { toast } from "sonner";
import { BookLabel } from "./NoteOptions";
import { stamps } from "./discovery";

const action =
  "text-sm font-ui underline underline-offset-4 text-ns-ink-secondary hover:text-ns-accent";
function useSaved(uid: string) {
  const client = useQueryClient();
  const queryKey = ["saved-stories", uid];
  const list = useQuery({
    queryKey,
    enabled: !!uid,
    queryFn: () => readingHistoryRepo.savedStories(),
    staleTime: 60000,
  });
  const toggle = useMutation({
    mutationFn: ({ id, save }: { id: string; save: boolean }) =>
      readingHistoryRepo.saveForLater(id, save),
    onSuccess: async (_, input) => {
      await client.invalidateQueries({ queryKey });
      toast.success(
        input.save ? "Saved privately to My Shelf" : "Removed from My Shelf",
      );
    },
    onError: () => {
      toast.error("Couldn’t update My Shelf. Try again.");
    },
  });
  return { list, toggle };
}

function Book({
  story,
  preview = false,
  shelf = false,
}: {
  story: ReviewStory;
  preview?: boolean;
  shelf?: boolean;
}) {
  const { uid } = useAuthIdentity();
  const { list, toggle } = useSaved(preview ? "" : (uid ?? ""));
  const saved = list.data?.some((b) => b.id === story.id);
  return (
    <div className="flex gap-2 items-center mt-3 bg-ns-surface rounded-ns p-2">
      <Link
        className="flex items-center gap-3 min-w-0 flex-1 hover:underline"
        onClick={() => {
          if (!shelf) guestbookRepo.recordEvent("story-open");
        }}
        to={`/story/${story.id}`}
      >
        <BookLabel story={story} />
        <span className="sr-only">View story</span>
      </Link>
      {uid &&
        !preview &&
        (list.isError ? (
          <button
            type="button"
            className={action}
            onClick={() => list.refetch()}
          >
            Retry saves
          </button>
        ) : (
          <button
            type="button"
            className={action + " shrink-0"}
            disabled={toggle.isPending || !list.data}
            title={
              saved ? "Remove from private saves" : "Save privately to My Shelf"
            }
            onClick={() => toggle.mutate({ id: story.id, save: !saved })}
          >
            {saved ? "Remove save" : "Save for later"}
          </button>
        ))}
    </div>
  );
}

export function SavedStories({ uid }: { uid: string }) {
  const { list } = useSaved(uid);
  if (list.isError)
    return (
      <button onClick={() => list.refetch()}>
        Retry loading saved stories
      </button>
    );
  if (!list.data?.length) return null;
  return (
    <section className="mb-8 text-ns-ink">
      <h2 className="font-heading text-xl">Saved for later</h2>
      <p className="text-sm font-ui text-ns-ink-secondary">
        Only you can see these saves.
      </p>
      {list.data.map((story) => (
        <Book key={story.id} story={story} shelf />
      ))}
    </section>
  );
}

export function DiscoveryCards({
  entry,
  preview = false,
  hidden = false,
}: {
  entry: Partial<IGuestbookEntry>;
  preview?: boolean;
  hidden?: boolean;
}) {
  const { community, chapter, stamp, signature, club, books } =
    entry.discovery ?? {};
  return (
    <>
      {entry.story && <Book story={entry.story} preview={preview} />}
      {!hidden && (
        <>
          {chapter && entry.story && (
            <div className="mt-2 pl-3 border-l-2 border-ns-border">
              {chapter.quote && (
                <blockquote className="text-lg font-body italic whitespace-pre-wrap break-words">
                  “{chapter.quote}”
                </blockquote>
              )}
              <Link
                className={action}
                onClick={() => guestbookRepo.recordEvent("story-open")}
                to={`/story/${entry.story.id}/read/${chapter.id}`}
              >
                {chapter.title} by {entry.story.author}
              </Link>
            </div>
          )}
          {books?.map((book) => (
            <Book key={book.id} story={book} preview={preview} />
          ))}
          {club && (
            <Link
              to={`/book-clubs/${club.id}`}
              className="block mt-3 p-3 rounded-ns bg-ns-surface font-heading text-lg hover:underline break-words"
            >
              Book club · {club.name}
            </Link>
          )}
          {(signature || stamp) && (
            <p className="mt-3 font-body italic text-ns-ink-secondary break-words">
              {stamp && (
                <span
                  aria-label={stamp}
                  className="mr-2 text-ns-accent text-lg"
                >
                  {stamps[stamp]}
                </span>
              )}
              {signature}
            </p>
          )}
        </>
      )}
      {community && (
        <p className="mt-2 font-ui text-xs text-ns-ink-secondary">
          Shared with Community
        </p>
      )}
    </>
  );
}

const reactions = {
  inspiring: "Inspiring",
  beautiful: "Beautifully written",
  encourage: "Keep going",
};
export function Reactions({
  entry,
  enabled,
}: {
  entry: IGuestbookEntry;
  enabled: boolean;
}) {
  const client = useQueryClient();
  const { reactions: counts, myReaction } = entry.discovery ?? {};
  const react = useMutation({
    mutationFn: (key: string) =>
      guestbookRepo.react(
        entry.ownerId,
        entry.id,
        myReaction === key ? "" : key,
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: ["guestbook"] }),
    onError: () => {
      toast.error("Couldn’t update reaction. Try again.");
    },
  });
  return (
    <div className="flex flex-wrap gap-3 font-ui text-xs text-ns-ink-secondary empty:hidden mt-3">
      {Object.entries(reactions).map(([key, label]) =>
        enabled ? (
          <button
            type="button"
            className="aria-pressed:text-ns-accent aria-pressed:underline underline-offset-4 py-1"
            aria-pressed={myReaction === key}
            key={key}
            disabled={react.isPending}
            onClick={() => react.mutate(key)}
          >
            {label} {counts?.[key] || ""}
          </button>
        ) : counts?.[key] ? (
          <span key={key}>
            {label} {counts[key]}
          </span>
        ) : null,
      )}
    </div>
  );
}
