import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  publicStoryRepo,
  type ReviewStory,
} from "@novelsync/story-data-client";
import { useBookClubs } from "@/hooks/queries/useBookClubQueries";
import { NoteOptions, StoryPicker, type NoteExtras } from "./NoteOptions";
import { DiscoveryCards } from "./DiscoveryCards";
import { labels, stamps, type Extras } from "./discovery";

const field =
  "mt-1 block p-2 w-full bg-ns-surface rounded-ns border border-ns-border text-ns-ink text-sm";
function Club({
  choose,
  value,
}: {
  choose: (club?: Extras["club"]) => void;
  value: Extras["club"];
}) {
  const clubs = useBookClubs();
  return clubs.isError ? (
    <button type="button" onClick={() => clubs.refetch()}>
      Retry loading clubs
    </button>
  ) : (
    <label>
      Book club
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
      <button type="button" onClick={() => data.refetch()}>
        Retry loading chapters
      </button>
    );
  if (!data.data?.chapters.length) return null;
  return (
    <div className="mb-3">
      <label>
        Link a released chapter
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
        <label className="block mt-2">
          Exact quote (optional)
          <textarea
            className={field}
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

export function DiscoveryFields({
  value,
  change,
  owner,
  content,
  wall = false,
}: {
  value: NoteExtras;
  change: (next: NoteExtras) => void;
  owner: string;
  content: string;
  wall?: boolean;
}) {
  const [picker, setPicker] = useState(false);
  const d = value.discovery ?? {};
  const update = (patch: Partial<Extras>) =>
    change({ ...value, discovery: { ...d, ...patch } });
  const books = d.books ?? [];
  return (
    <div className="text-sm font-ui text-ns-ink-secondary space-y-2 min-w-0">
      {value.kind === "list" ? (
        <>
          <p>
            Choose 2–5 published stories. This list is public and separate from
            your private saves.
          </p>
          {books.map((book) => (
            <div key={book.id} className="flex justify-between gap-2">
              <span className="truncate">{book.title}</span>
              <button
                type="button"
                onClick={() =>
                  update({ books: books.filter((b) => b.id !== book.id) })
                }
              >
                Remove
              </button>
            </div>
          ))}
          {books.length < 5 && (
            <button
              type="button"
              className="underline"
              onClick={() => setPicker(!picker)}
            >
              {picker ? "Close picker" : "Add a story"}
            </button>
          )}
          {picker && (
            <StoryPicker
              ownerId={owner}
              select={(book) => {
                if (!books.some((b) => b.id === book.id))
                  update({ books: [...books, book] });
                setPicker(false);
              }}
            />
          )}
        </>
      ) : value.kind === "club" ? (
        <Club value={d.club} choose={(club) => update({ club })} />
      ) : (
        <>
          <NoteOptions
            ownerId={owner}
            value={value}
            onChange={change}
            disabled={false}
          />
          {value.story && (
            <Chapter
              story={value.story}
              chapter={d.chapter}
              update={(chapter) => update({ chapter })}
            />
          )}
        </>
      )}
      {wall && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={!!d.community}
            onChange={(e) => update({ community: e.target.checked })}
          />
          Also share this post in Community
        </label>
      )}
      <details>
        <summary className="cursor-pointer">Signature and stamp</summary>
        <label>
          Signature
          <input
            className={field}
            maxLength={80}
            value={d.signature ?? ""}
            onChange={(e) => update({ signature: e.target.value })}
          />
        </label>
        <label>
          Stamp
          <select
            className={field}
            value={d.stamp ?? ""}
            onChange={(e) =>
              update({
                stamp: (e.target.value || undefined) as Extras["stamp"],
              })
            }
          >
            <option value="">No stamp</option>
            {Object.entries(stamps).map(([key, icon]) => (
              <option key={key} value={key}>
                {icon} {key}
              </option>
            ))}
          </select>
        </label>
      </details>
      <details>
        <summary className="cursor-pointer">Preview post</summary>
        <div className="mt-2 p-3 border-l-2 border-ns-accent text-ns-ink">
          <p>
            {labels[value.kind ?? "note"]} · Public
            {value.spoiler ? " · Spoiler (hidden until revealed)" : ""}
          </p>
          <p className="whitespace-pre-wrap break-words font-body text-lg">
            {content.trim()}
          </p>
          <div inert>
            <DiscoveryCards preview entry={value} />
          </div>
        </div>
      </details>
    </div>
  );
}
