import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type GuestbookSettings,
  guestbookRepo,
} from "@novelsync/story-data-client";
import {
  useGuestbookPin,
  useGuestbookSettings,
} from "@/hooks/queries/useGuestbookSettings";
import { AttachedStory, StoryPicker } from "./NoteOptions";

const choices: Record<string, string> = {
  critique: "Open to critique",
  beta: "Looking for beta readers",
  questions: "Questions welcome",
  encouragement: "Encouragement only",
  sharing: "Just sharing",
};

export function GuestbookWelcome({
  settings,
}: {
  settings?: GuestbookSettings;
}) {
  if (!settings || (!settings.welcome && !settings.feedback.length))
    return null;
  return (
    <div className="mb-5 border-l-2 border-ns-accent pl-4">
      {settings.welcome && (
        <p className="font-body text-xl leading-relaxed text-ns-ink whitespace-pre-wrap break-words">
          {settings.welcome}
        </p>
      )}
      {settings.feedback.length > 0 && (
        <p className="mt-2 text-sm text-ns-ink-secondary font-ui">
          {settings.feedback.map((key) => choices[key]).join(" · ")}
        </p>
      )}
    </div>
  );
}

export function FeaturedStory({ settings }: { settings?: GuestbookSettings }) {
  if (!settings?.story) return null;
  return (
    <aside className="mb-5 min-w-0">
      <h2 className="font-heading text-lg text-ns-ink">Featured story</h2>
      <AttachedStory story={settings.story} />
      {settings.introduction && (
        <p className="mt-2 font-body text-base text-ns-ink-secondary whitespace-pre-wrap break-words">
          {settings.introduction}
        </p>
      )}
    </aside>
  );
}

const field =
  "block mt-2 p-3 w-full resize-y rounded-ns border border-ns-border bg-ns-surface text-ns-ink font-body text-lg";
const action = "text-sm font-ui text-ns-accent underline underline-offset-4";

function Editor({
  ownerId,
  settings,
}: {
  ownerId: string;
  settings: GuestbookSettings;
}) {
  const [draft, setDraft] = useState(settings);
  const [choosing, setChoosing] = useState(false);
  const client = useQueryClient();
  const pin = useGuestbookPin(ownerId);
  const save = useMutation({
    mutationFn: () => guestbookRepo.saveSettings(ownerId, draft),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["guestbook-settings", ownerId] }),
  });
  const update = (patch: Partial<GuestbookSettings>) => {
    save.reset();
    setDraft({ ...draft, ...patch });
  };
  return (
    <section className="mb-8 text-ns-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
        <h2 className="font-heading text-2xl">Your welcome</h2>
        <Link className={action} to={`/guestbook/${ownerId}?preview=1`}>
          Preview saved guestbook
        </Link>
      </div>
      <fieldset
        disabled={save.isPending}
        className="space-y-6 min-w-0 font-ui text-sm"
      >
        <label className="block">
          Welcome message or question
          <textarea
            rows={3}
            maxLength={400}
            value={draft.welcome}
            onChange={(e) => update({ welcome: e.target.value })}
            className={field}
            placeholder="Which character would you trust with a secret?"
          />
        </label>
        <fieldset>
          <legend className="font-semibold">
            What kind of feedback would you like?
          </legend>
          <p className="text-ns-ink-secondary mt-1">
            These preferences appear above the signing form. Posting permissions
            are separate.
          </p>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-3">
            {Object.entries(choices).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.feedback.includes(key)}
                  onChange={(e) =>
                    update({
                      feedback: e.target.checked
                        ? [...draft.feedback, key]
                        : draft.feedback.filter((f) => f !== key),
                    })
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          {draft.story ? (
            <>
              <FeaturedStory settings={{ ...draft, introduction: "" }} />
              <button
                className={action}
                onClick={() => update({ story: undefined, introduction: "" })}
              >
                Remove featured story
              </button>
              <label className="block mt-4">
                Introduce this story
                <textarea
                  rows={2}
                  maxLength={240}
                  value={draft.introduction}
                  onChange={(e) => update({ introduction: e.target.value })}
                  className={field}
                  placeholder="Why should a new reader start here?"
                />
              </label>
            </>
          ) : (
            <>
              <button
                className={action}
                aria-expanded={choosing}
                onClick={() => setChoosing(!choosing)}
              >
                {choosing ? "Close picker" : "Feature one of your stories"}
              </button>
              {choosing && (
                <StoryPicker
                  ownerId={ownerId}
                  ownOnly
                  select={(story) => {
                    update({ story });
                    setChoosing(false);
                  }}
                />
              )}
            </>
          )}
        </div>
        <div className="flex gap-3 items-center flex-wrap">
          <button
            className="bg-ns-accent text-white font-semibold px-5 py-2.5 rounded-full disabled:opacity-50"
            onClick={() => save.mutate()}
          >
            {save.isPending ? "Saving…" : "Save guestbook"}
          </button>
          {save.isSuccess && <span role="status">Guestbook saved.</span>}
          {save.isError && (
            <span role="alert">
              Couldn’t save. Check that your featured story is still published
              and try again.
            </span>
          )}
        </div>
      </fieldset>
      <div className="mt-6 py-5 border-y border-ns-border">
        <h3 className="font-heading text-xl">Pinned entry</h3>
        <p className="text-sm text-ns-ink-secondary my-2">
          Open an entry’s menu on your wall and choose “Pin to guestbook”. A new
          pin replaces the previous one.
        </p>
        {settings.pinnedId && (
          <button
            disabled={pin.isPending}
            className={action}
            onClick={() => pin.mutate({ id: settings.pinnedId!, pin: false })}
          >
            Unpin current entry
          </button>
        )}
      </div>
    </section>
  );
}

export default function GuestbookPersonalization({
  ownerId,
}: {
  ownerId: string;
}) {
  const settings = useGuestbookSettings(ownerId);
  if (settings.isError)
    return (
      <button onClick={() => settings.refetch()}>
        Couldn’t load your welcome. Try again
      </button>
    );
  return settings.data ? (
    <Editor key={ownerId} ownerId={ownerId} settings={settings.data} />
  ) : (
    <p>Loading your welcome…</p>
  );
}
