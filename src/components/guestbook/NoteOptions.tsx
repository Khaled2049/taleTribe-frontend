import { useState } from "react";
import { BookOpen, EyeOff, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  guestbookRepo,
  publicStoryRepo,
  type IGuestbookEntry,
} from "@novelsync/story-data-client";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { Chip, ToolButton, focusRing } from "./ComposerTools";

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

const row = "flex w-full items-center gap-3 p-2 rounded-ns hover:bg-ns-surface";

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
  const note = "px-2 py-3 text-[13px] text-ns-ink-muted";
  return (
    <div
      className="rounded-ns-lg border border-ns-border bg-ns-elevated p-1.5"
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
            : "Search by title or author"
        }
        className={`w-full rounded-ns border-0 bg-ns-surface px-3 py-2 font-ui text-sm text-ns-ink placeholder:text-ns-ink-muted ${focusRing}`}
        value={term}
        onChange={(e) => setTerm(e.target.value)}
      />
      <div className="mt-1 max-h-60 overflow-y-auto" aria-live="polite">
        {waiting || short ? (
          <p className={note}>Type at least 3 characters to search.</p>
        ) : query.isError ? (
          <button
            type="button"
            className={note + " text-ns-accent"}
            onClick={() => query.refetch()}
          >
            Couldn’t load stories. Try again
          </button>
        ) : !query.data ? (
          <p className={note}>Loading stories…</p>
        ) : (
          <>
            {!search && query.data.pages[0].stories.length > 0 && (
              <p className="px-2 pb-1 pt-2 text-xs text-ns-ink-muted">
                Published by the guestbook owner
              </p>
            )}
            {!query.data.pages[0].stories.length && (
              <p className={note}>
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
                    className={`${row} ${focusRing}`}
                    onClick={() => select(story)}
                  >
                    <BookLabel story={story} />
                  </button>
                );
              })}
            {query.hasNextPage && (
              <button
                type="button"
                className={note + " font-semibold text-ns-accent"}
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
    <fieldset disabled={disabled} className="min-w-0 py-2 font-ui text-sm">
      {value.story && (
        <div className="mb-2 flex items-center gap-3 rounded-ns-lg border border-ns-border p-2">
          <BookLabel story={value.story} />
          <button
            type="button"
            aria-label="Remove story"
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-ns-ink-muted hover:bg-ns-surface hover:text-ns-ink ${focusRing}`}
            onClick={() =>
              onChange({
                ...value,
                story: undefined,
                discovery: { ...value.discovery, chapter: undefined },
              })
            }
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {open && !disabled && (
        <div className="mb-2">
          <StoryPicker
            ownerId={ownerId}
            select={(story) => {
              onChange({ ...value, story });
              setOpen(false);
            }}
          />
        </div>
      )}
      {value.spoiler && (
        <div className="mb-2">
          <Chip
            removeLabel="Remove spoiler warning"
            onRemove={() => onChange({ ...value, spoiler: false })}
          >
            Hidden as a spoiler
          </Chip>
        </div>
      )}
      <div className="flex items-center gap-0.5">
        {!value.story && (
          <ToolButton
            label="Attach a story"
            pressed={open}
            onClick={() => setOpen(!open)}
          >
            <BookOpen size={17} aria-hidden="true" />
          </ToolButton>
        )}
        <ToolButton
          label="Hide as a spoiler"
          pressed={!!value.spoiler}
          onClick={() => onChange({ ...value, spoiler: !value.spoiler })}
        >
          <EyeOff size={17} aria-hidden="true" />
        </ToolButton>
      </div>
    </fieldset>
  );
}
