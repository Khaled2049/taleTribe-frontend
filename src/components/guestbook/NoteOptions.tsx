import { useState } from "react";
import { BookOpen, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  guestbookRepo,
  publicStoryRepo,
  type IGuestbookEntry,
} from "@novelsync/story-data-client";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

export type NoteExtras = Pick<
  IGuestbookEntry,
  "story" | "spoiler" | "kind" | "discovery"
>;
type Book = NonNullable<NoteExtras["story"]>;

export function BookLabel({ story }: { story: Book }) {
  return (
    <>
      {story.cover ? (
        <img
          loading="lazy"
          alt=""
          src={story.cover}
          className="w-10 h-14 shrink-0 object-cover rounded-sm"
        />
      ) : (
        <span className="w-10 h-14 shrink-0 grid place-items-center bg-ns-accent-subtle text-ns-accent rounded-sm">
          <BookOpen size={18} />
        </span>
      )}
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate font-heading text-base text-ns-ink">
          {story.title}
        </span>
        <span className="block truncate text-ns-ink-secondary text-xs font-ui">
          by {story.author}
        </span>
      </span>
    </>
  );
}

const row =
  "flex w-full items-center gap-3 p-2 rounded-ns hover:bg-ns-surface-hover";

export function AttachedStory({ story }: { story: Book }) {
  return (
    <Link
      onClick={() => guestbookRepo.recordEvent("story-open")}
      to={`/story/${story.id}`}
      className={row + " mt-3 bg-ns-surface"}
    >
      <BookLabel story={story} />
      <span className="text-ns-accent font-ui text-sm font-semibold">
        View story
      </span>
    </Link>
  );
}

export function StoryPicker({
  ownOnly = false,
  ownerId,
  select,
}: {
  ownerId: string;
  ownOnly?: boolean;
  select: (story: Book) => void;
}) {
  const [term, setTerm] = useState("");
  const search = useDebouncedValue(term.trim());
  const waiting = term.trim() !== search;
  const short = search.length > 0 && search.length < 3;
  const query = useInfiniteQuery({
    queryKey: ["guestbook-stories", ownerId, search, ownOnly],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      publicStoryRepo.getPublishedStories(
        pageParam,
        undefined,
        search,
        search && !ownOnly ? {} : { author: ownerId },
      ),
    getNextPageParam: (page) => page.cursor ?? undefined,
    enabled: !short,
  });
  return (
    <div
      className="my-2 border border-ns-border rounded-ns p-2"
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement)
          e.preventDefault();
      }}
    >
      <input
        autoFocus
        type="search"
        aria-label="Search published stories"
        placeholder={
          ownOnly
            ? "Search your published stories"
            : "Search all published stories by title or author"
        }
        className="w-full bg-ns-surface rounded-ns p-2 text-ns-ink"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
      />
      <div className="max-h-60 overflow-y-auto mt-2" aria-live="polite">
        {waiting || short ? (
          "Enter at least 3 characters to search."
        ) : query.isError ? (
          <button type="button" onClick={() => query.refetch()}>
            Couldn’t load stories. Try again
          </button>
        ) : !query.data ? (
          "Loading stories…"
        ) : (
          <>
            {!search && (
              <p className="text-ns-ink-muted px-2">
                Published by the guestbook owner
              </p>
            )}
            {!query.data.pages[0].stories.length && (
              <p className="p-2">
                {search
                  ? "No matches. Try another title or author."
                  : ownOnly
                    ? "Publish a story to feature it here."
                    : "No published stories here yet. Search above to recommend one."}
              </p>
            )}
            {query.data.pages
              .flatMap((page) => page.stories)
              .map((book) => {
                const story = {
                  id: book.id,
                  title: book.title,
                  author: book.author,
                  cover: book.thumbnailUrl || book.coverImageUrl,
                };
                return (
                  <button
                    key={book.id}
                    type="button"
                    className={row}
                    onClick={() => select(story)}
                  >
                    <BookLabel story={story} />
                  </button>
                );
              })}
            {query.hasNextPage && (
              <button
                type="button"
                disabled={query.isFetchingNextPage}
                onClick={() => query.fetchNextPage()}
              >
                More stories
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function NoteOptions({
  ownerId,
  value,
  onChange,
  disabled,
}: {
  ownerId: string;
  value: NoteExtras;
  onChange: (next: NoteExtras) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <fieldset
      disabled={disabled}
      className="min-w-0 text-sm font-ui text-ns-ink-secondary py-2"
    >
      {value.story && (
        <div className="flex items-center gap-3 p-2 mb-2 rounded-ns bg-ns-surface">
          <BookLabel story={value.story} />
          <button
            type="button"
            className="p-2"
            aria-label="Remove story"
            onClick={() =>
              onChange({
                ...value,
                story: undefined,
                discovery: { ...value.discovery, chapter: undefined },
              })
            }
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div className="flex gap-3 flex-wrap items-center justify-between">
        {!value.story && (
          <button
            type="button"
            aria-expanded={open}
            className="flex items-center gap-2 text-ns-accent font-semibold"
            onClick={() => setOpen(!open)}
          >
            <BookOpen size={16} />
            {open ? "Close picker" : "Attach a story"}
          </button>
        )}
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={!!value.spoiler}
            onChange={(e) => onChange({ ...value, spoiler: e.target.checked })}
          />
          Contains spoilers
        </label>
      </div>
      {open && !disabled && (
        <StoryPicker
          ownerId={ownerId}
          select={(story) => {
            onChange({ ...value, story });
            setOpen(false);
          }}
        />
      )}
    </fieldset>
  );
}
