import {
  LIMITS,
  STORY_CHANGE_FIELDS_BY_KIND,
  type StoryChange,
  type StoryChangeFields,
} from "@novelsync/assistant-contracts";
import type { Character, Place } from "@novelsync/story-data-client";
import { ChapterSelect } from "@/components/plot/ChapterSelect";
import type { ChapterOption } from "@/components/plot/plotChapters";
import { LocationSelect } from "@/components/plot/LocationSelect";
import { MultiSelectCharacters } from "@/components/plot/MultiSelectCharacters";
import {
  PACING_OPTIONS,
  STORY_BEAT_OPTIONS,
} from "@/components/plot/plotOptions";
import { FIELD_LABEL } from "../storyFieldLabels";
import { changeKind } from "@/components/chat/storyChangeApply";

export type PlotChoices = {
  chapters?: ChapterOption[];
  characters?: Character[];
  places?: Place[];
};
const field =
  "block mt-1 w-full min-w-0 rounded-ns border border-ns-border bg-ns-bg px-3 py-2 text-sm text-ns-ink font-normal focus:outline-none focus:ring-2 focus:ring-ns-accent";
export function DraftFields({
  draft,
  previous,
  onEdit,
  chapters = [],
  characters = [],
  places = [],
}: PlotChoices & {
  draft: StoryChange;
  previous?: object;
  onEdit: (draft: StoryChange) => void;
}) {
  const kind = changeKind(draft);
  const fields = draft.fields;
  function update(
    key: keyof StoryChangeFields,
    value: StoryChangeFields[keyof StoryChangeFields],
  ) {
    const next = { ...fields, [key]: value };
    if ((value === undefined || value === "") && !previous) delete next[key];
    onEdit({
      ...draft,
      fields: next,
      label: previous ? draft.label : next.name?.trim() || draft.label,
    });
  }
  return (
    <div className="grid min-w-0 gap-3 font-ui text-xs font-medium text-ns-ink-secondary">
      {STORY_CHANGE_FIELDS_BY_KIND[kind].map((key) => {
        if (draft.entityId && !(key in fields)) return null;
        const before = previous as Record<string, unknown> | undefined;
        const prior =
          key === "chapter"
            ? chapters.find((c) => c.id === before?.chapterId)?.label
            : key === "characterIds"
              ? characters
                  .filter((c) =>
                    (before?.characterIds as string[] | undefined)?.includes(
                      c.id,
                    ),
                  )
                  .map((c) => c.name)
                  .join(", ")
              : key === "locationId"
                ? places.find((p) => p.id === before?.locationId)?.name
                : before?.[key];
        const old = previous && (
          <span className="mt-1 block whitespace-pre-wrap break-words font-normal text-ns-ink-muted">
            Currently {String(prior ?? "") || "empty"}
          </span>
        );
        const value = fields[key];
        if (key === "chapter")
          return (
            <label key={key}>
              Chapter {old}
              <ChapterSelect
                className={field}
                chapters={chapters}
                value={draft.boundChapter?.id}
                onChange={(id) => {
                  const label =
                    chapters.find((c) => c.id === id)?.label ?? "Unassigned";
                  onEdit({
                    ...draft,
                    fields: { ...fields, chapter: id ?? "unassigned" },
                    boundChapter: { id, label },
                  });
                }}
              />
            </label>
          );
        if (key === "characterIds")
          return characters.length > 0 ? (
            <fieldset key={key}>
              <legend className="mb-1">Characters{old}</legend>
              <MultiSelectCharacters
                characters={characters}
                selectedIds={fields.characterIds ?? []}
                onChange={(ids) => update(key, ids)}
              />
            </fieldset>
          ) : null;
        if (key === "locationId")
          return places.length > 0 ? (
            <fieldset key={key}>
              <legend className="mb-1">Location{old}</legend>
              <LocationSelect
                places={places}
                selectedId={fields.locationId ?? null}
                onChange={(id) => update(key, id ?? undefined)}
              />
            </fieldset>
          ) : null;
        const options =
          key === "pacing"
            ? PACING_OPTIONS
            : key === "storyBeat"
              ? STORY_BEAT_OPTIONS
              : null;
        return (
          <label key={key} className="min-w-0">
            {FIELD_LABEL[key]}
            {old}
            {options ? (
              <select
                className={field}
                value={
                  value ?? (key === "pacing" ? "moderate" : "rising_action")
                }
                onChange={(e) => update(key, e.target.value)}
              >
                {options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : key === "age" ? (
              <input
                type="number"
                className={field}
                min={0}
                max={100000}
                value={value ?? ""}
                onChange={(e) =>
                  update(
                    key,
                    e.target.value === "" ? undefined : e.target.valueAsNumber,
                  )
                }
              />
            ) : key === "name" || key === "emotionalTone" ? (
              <input
                className={field}
                required={key === "name"}
                maxLength={
                  key === "name"
                    ? LIMITS.entityNameChars
                    : LIMITS.entityShortChars
                }
                value={value ?? ""}
                onChange={(e) => update(key, e.target.value)}
              />
            ) : (
              <textarea
                rows={3}
                maxLength={LIMITS.entityProseChars}
                className={field + " resize-y leading-relaxed"}
                value={value ?? ""}
                onChange={(e) => update(key, e.target.value)}
              />
            )}
          </label>
        );
      })}
    </div>
  );
}
