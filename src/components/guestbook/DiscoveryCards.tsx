import { ShelfList } from "@/components/story/ShelfPager";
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
import { focusRing } from "./ComposerTools";
import { Bookmark, BookmarkCheck, SmilePlus, Users } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const action = `font-ui text-[13px] text-ns-ink-secondary hover:text-ns-accent ${focusRing}`;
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
    <div className="mt-3 flex items-center gap-2 rounded-ns-lg border border-ns-border p-2 pr-3 transition-colors hover:border-ns-border-strong">
      <Link
        className={`flex min-w-0 flex-1 items-center gap-3 rounded-ns ${focusRing}`}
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
            className={`${action} inline-flex shrink-0 items-center gap-1.5 rounded-full ${saved ? "text-ns-accent" : ""}`}
            disabled={toggle.isPending || !list.data}
            aria-pressed={!!saved}
            title={
              saved ? "Remove from private saves" : "Save privately to My Shelf"
            }
            onClick={() => toggle.mutate({ id: story.id, save: !saved })}
          >
            {saved ? (
              <BookmarkCheck size={15} aria-hidden="true" />
            ) : (
              <Bookmark size={15} aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {saved ? "Saved" : "Save for later"}
            </span>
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
  if (list.isPending || !list.data?.length)
    return (
      <p
        role="status"
        className="py-16 text-center font-ui text-sm text-ns-ink-secondary"
      >
        {list.isPending
          ? "Loading…"
          : "Stories you save for later will appear here."}
      </p>
    );
  return (
    <section className="pt-2 text-ns-ink">
      <ShelfList items={list.data}>
        {(rows) =>
          rows.map((story) => <Book key={story.id} story={story} shelf />)
        }
      </ShelfList>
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
            <div className="mt-3 border-l-2 border-ns-accent pl-4">
              {chapter.quote && (
                <blockquote className="mb-1 whitespace-pre-wrap break-words font-body text-lg italic text-ns-ink">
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
              className={`mt-3 block break-words rounded-ns-lg border border-ns-border px-4 py-3 no-underline transition-colors hover:border-ns-border-strong ${focusRing}`}
            >
              <span className="block font-ui text-xs text-ns-ink-muted">
                Book club
              </span>
              <span className="font-heading text-xl text-ns-ink">
                {club.name}
              </span>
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
        <p className="mt-3 flex items-center gap-1.5 font-ui text-xs text-ns-ink-muted">
          <Users size={12} aria-hidden="true" />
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
  className = "",
}: {
  entry: IGuestbookEntry;
  enabled: boolean;
  className?: string;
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
  const given = Object.entries(reactions).filter(([key]) => counts?.[key]);
  const summary = given.map(([key, label]) => (
    <span key={key} className={myReaction === key ? "text-ns-accent" : ""}>
      {label} <span className="tabular-nums">{counts?.[key]}</span>
    </span>
  ));
  if (!enabled)
    return given.length ? (
      <span className="flex flex-wrap gap-x-3 px-2.5 font-ui text-[13px] text-ns-ink-muted">
        {summary}
      </span>
    ) : null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={react.isPending}
        aria-label={
          myReaction
            ? `Reacted: ${reactions[myReaction as keyof typeof reactions]}`
            : "React"
        }
        className={`${className} ${myReaction ? "text-ns-accent" : ""}`}
      >
        <SmilePlus size={15} aria-hidden="true" />
        {given.length ? (
          <span className="flex flex-wrap gap-x-3 font-medium">{summary}</span>
        ) : (
          "React"
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        {Object.entries(reactions).map(([key, label]) => (
          <DropdownMenuCheckboxItem
            key={key}
            checked={myReaction === key}
            onSelect={() => react.mutate(key)}
          >
            {label}
            {counts?.[key] ? (
              <span className="ml-auto pl-3 tabular-nums text-ns-ink-muted">
                {counts[key]}
              </span>
            ) : null}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
