import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, EyeOff, PenLine, Users, X } from "lucide-react";
import {
  publicStoryRepo,
  type ReviewStory,
} from "@novelsync/story-data-client";
import { useBookClubs } from "@/hooks/queries/useBookClubQueries";
import { BookLabel, StoryPicker, type NoteExtras } from "./NoteOptions";
import { stamps, type Extras } from "./discovery";
import { Chip, ToolButton, focusRing } from "./ComposerTools";

const field = `block w-full rounded-ns border-0 bg-ns-surface px-3 py-2 font-ui text-sm text-ns-ink placeholder:text-ns-ink-muted ${focusRing}`;
const caption = "block mb-1 font-ui text-xs font-medium text-ns-ink-muted";

function Club({
  choose,
  value,
}: {
  choose: (club?: Extras["club"]) => void;
  value: Extras["club"];
}) {
  const clubs = useBookClubs();
  return clubs.isError ? (
    <button
      type="button"
      className="text-ns-accent"
      onClick={() => clubs.refetch()}
    >
      Couldn’t load your clubs. Try again
    </button>
  ) : (
    <label className="block">
      <span className={caption}>Book club</span>
      <select
        className={field}
        value={value?.id ?? ""}
        onChange={(e) => {
          const club = clubs.data?.find((c) => c.id === e.target.value);
          choose(club ? { id: club.id, name: club.name } : undefined);
        }}
      >
        <option value="">Choose a club</option>
        {clubs.data?.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Chapter({
  story,
  chapter,
  update,
}: {
  story: ReviewStory;
  chapter: Extras["chapter"];
  update: (chapter?: Extras["chapter"]) => void;
}) {
  const data = useQuery({
    queryKey: ["released-chapters", story.id],
    queryFn: () => publicStoryRepo.getStoryDetail(story.id),
  });
  if (data.isError)
    return (
      <button
        type="button"
        className="text-ns-accent"
        onClick={() => data.refetch()}
      >
        Couldn’t load chapters. Try again
      </button>
    );
  if (!data.data?.chapters.length) return null;
  return (
    <div className="grid gap-2">
      <label className="block">
        <span className={caption}>Chapter</span>
        <select
          className={field}
          value={chapter?.id ?? ""}
          onChange={(e) => {
            const c = data.data?.chapters.find((c) => c.id === e.target.value);
            update(c ? { id: c.id, title: c.title } : undefined);
          }}
        >
          <option value="">Whole story</option>
          {data.data.chapters.map((c) => (
            <option value={c.id} key={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </label>
      {chapter && (
        <label className="block">
          <span className={caption}>Quote, optional</span>
          <textarea
            className={field + " resize-none font-body text-base italic"}
            rows={2}
            maxLength={240}
            placeholder="Paste up to 240 characters from this chapter"
            value={chapter.quote ?? ""}
            onChange={(e) => update({ ...chapter, quote: e.target.value })}
          />
        </label>
      )}
    </div>
  );
}

function AttachedBook({
  story,
  onRemove,
  children,
}: {
  story: ReviewStory;
  onRemove: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-ns-lg border border-ns-border p-2">
      <div className="flex items-center gap-3">
        <BookLabel story={story} />
        <button
          type="button"
          aria-label={`Remove ${story.title}`}
          onClick={onRemove}
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-ns-ink-muted hover:bg-ns-surface hover:text-ns-ink ${focusRing}`}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      {children && <div className="mt-2 px-1 pb-1">{children}</div>}
    </div>
  );
}

const missing: Partial<Record<NonNullable<NoteExtras["kind"]>, string>> = {
  recommendation: "Attach the story you’re recommending.",
  list: "Add 2 to 5 published stories. The list is public.",
  club: "Choose the club you’re inviting readers to.",
};

/**
 * The composer's options as one row of icon toggles. Whatever is attached shows
 * above the row in the shape it will be posted, so there is no separate preview.
 */
export function DiscoveryFields({
  value,
  change,
  owner,
  wall = false,
  leading,
  trailing,
}: {
  value: NoteExtras;
  change: (next: NoteExtras) => void;
  owner: string;
  content?: string;
  wall?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
}) {
  const [panel, setPanel] = useState<"story" | "sign" | null>(null);
  const toggle = (next: "story" | "sign") =>
    setPanel(panel === next ? null : next);
  const d = value.discovery ?? {};
  const update = (patch: Partial<Extras>) =>
    change({ ...value, discovery: { ...d, ...patch } });
  const books = d.books ?? [];
  const isList = value.kind === "list";
  const isClub = value.kind === "club";
  const plain = !isList && !isClub;
  const hint = value.kind ? missing[value.kind] : undefined;
  const needsHint =
    (value.kind === "recommendation" && !value.story) ||
    (isList && books.length < 2) ||
    (isClub && !d.club);
  const signed = !!(d.signature || d.stamp);

  return (
    <div className="min-w-0 font-ui text-sm text-ns-ink-secondary">
      <div className="grid gap-2 empty:hidden">
        {needsHint && hint && (
          <p className="text-[13px] text-ns-ink-muted">{hint}</p>
        )}
        {isClub && <Club value={d.club} choose={(club) => update({ club })} />}
        {isList &&
          books.map((book) => (
            <AttachedBook
              key={book.id}
              story={book}
              onRemove={() =>
                update({ books: books.filter((b) => b.id !== book.id) })
              }
            />
          ))}
        {plain && value.story && (
          <AttachedBook
            story={value.story}
            onRemove={() =>
              change({
                ...value,
                story: undefined,
                discovery: { ...d, chapter: undefined },
              })
            }
          >
            <Chapter
              story={value.story}
              chapter={d.chapter}
              update={(chapter) => update({ chapter })}
            />
          </AttachedBook>
        )}
        {panel === "story" && (
          <StoryPicker
            ownerId={owner}
            select={(book) => {
              if (isList) {
                if (!books.some((b) => b.id === book.id))
                  update({ books: [...books, book] });
              } else change({ ...value, story: book });
              setPanel(null);
            }}
          />
        )}
        {panel === "sign" && (
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <label className="block">
              <span className={caption}>Sign as</span>
              <input
                autoFocus
                className={field + " font-body text-base italic"}
                maxLength={80}
                placeholder="A name, a line, a flourish"
                value={d.signature ?? ""}
                onChange={(e) => update({ signature: e.target.value })}
              />
            </label>
            <div role="group" aria-label="Stamp" className="flex gap-1">
              {Object.entries(stamps).map(([key, icon]) => (
                <ToolButton
                  key={key}
                  label={`${key[0].toUpperCase()}${key.slice(1)} stamp`}
                  pressed={d.stamp === key}
                  onClick={() =>
                    update({
                      stamp: (d.stamp === key
                        ? undefined
                        : key) as Extras["stamp"],
                    })
                  }
                >
                  <span className="text-lg leading-none">{icon}</span>
                </ToolButton>
              ))}
            </div>
          </div>
        )}
        {panel !== "sign" && signed && (
          <button
            type="button"
            onClick={() => setPanel("sign")}
            className={`justify-self-start rounded-ns text-left font-body text-base italic text-ns-ink-secondary hover:text-ns-ink ${focusRing}`}
          >
            {d.stamp && (
              <span aria-label={d.stamp} className="mr-2 text-ns-accent">
                {stamps[d.stamp]}
              </span>
            )}
            {d.signature}
          </button>
        )}
      </div>

      {(value.spoiler || d.community) && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {value.spoiler && (
            <Chip
              removeLabel="Remove spoiler warning"
              onRemove={() => change({ ...value, spoiler: false })}
            >
              Hidden as a spoiler
            </Chip>
          )}
          {d.community && (
            <Chip
              removeLabel="Stop sharing in Community"
              onRemove={() => update({ community: false })}
            >
              Also in Community
            </Chip>
          )}
        </div>
      )}

      <div className="mt-2 flex items-center gap-0.5">
        {leading}
        {((plain && !value.story) || (isList && books.length < 5)) && (
          <ToolButton
            label={isList ? "Add a story to the list" : "Attach a story"}
            pressed={panel === "story"}
            onClick={() => toggle("story")}
          >
            <BookOpen size={17} aria-hidden="true" />
          </ToolButton>
        )}
        {plain && (
          <ToolButton
            label="Hide as a spoiler"
            pressed={!!value.spoiler}
            onClick={() => change({ ...value, spoiler: !value.spoiler })}
          >
            <EyeOff size={17} aria-hidden="true" />
          </ToolButton>
        )}
        {wall && (
          <ToolButton
            label="Also share in Community"
            pressed={!!d.community}
            onClick={() => update({ community: !d.community })}
          >
            <Users size={17} aria-hidden="true" />
          </ToolButton>
        )}
        <ToolButton
          label="Sign with a name or stamp"
          pressed={panel === "sign" || signed}
          onClick={() => toggle("sign")}
        >
          <PenLine size={17} aria-hidden="true" />
        </ToolButton>
        {trailing && (
          <div className="ml-auto flex min-w-0 items-center gap-3 pl-2">
            {trailing}
          </div>
        )}
      </div>
    </div>
  );
}
