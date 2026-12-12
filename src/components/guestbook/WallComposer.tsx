import { DiscoveryFields } from "./DiscoveryFields";
import { postTypes, ready } from "./discovery";
import { type NoteExtras } from "./NoteOptions";
import React, { useState } from "react";
import { IUser } from "@/types/IUser";
import {
  GUESTBOOK_POLICY_LABELS,
  GuestbookPolicy,
} from "@/lib/guestbookPolicy";

interface WallComposerProps {
  currentUser: IUser;
  policy: GuestbookPolicy;
  onSubmit: (content: string, options: NoteExtras) => Promise<void>;
  isLoading?: boolean;
}

const MAX_CHARACTERS = 280;

/**
 * Always posts to the signed-in user's own wall — this is "post to your
 * wall" at the top of your personal feed, distinct from SignGuestbookForm,
 * which signs someone *else's* guestbook.
 */
const WallComposer: React.FC<WallComposerProps> = ({
  currentUser,
  policy,
  onSubmit,
  isLoading = false,
}) => {
  const [options, setOptions] = useState<NoteExtras>({});
  const [content, setContent] = useState("");
  const kind = (options.kind ?? "note") as keyof typeof postTypes;
  const initial = (currentUser.username || "?").charAt(0).toUpperCase();
  const audienceLabel = GUESTBOOK_POLICY_LABELS[policy].audience;

  const submit = async () => {
    if (
      !ready(options) ||
      !content.trim() ||
      isLoading ||
      content.length > MAX_CHARACTERS
    )
      return;
    try {
      await onSubmit(content.trim(), options);
      setOptions({});
      setContent("");
    } catch (error) {
      console.error("Error posting to wall:", error);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="border border-ns-border rounded-ns-lg bg-ns-elevated px-4 py-4 sm:px-[18px]"
    >
      <div className="flex gap-3">
        {/* Your own avatar is decoration on a composer that only ever posts as
            you — below sm it costs ~50px of a ~340px line, so it steps out. */}
        <div className="hidden sm:flex w-[38px] h-[38px] flex-shrink-0 rounded-full bg-ns-ink text-white items-center justify-center font-ui font-bold text-[15px]">
          {initial}
        </div>
        <div className="flex-1 min-w-0">
          <fieldset disabled={isLoading} className="min-w-0">
            <label className="text-sm font-ui text-ns-ink-secondary">
              Post type
              <select
                className="ml-2 bg-ns-surface p-2 text-ns-ink rounded-ns"
                value={kind}
                onChange={(e) =>
                  setOptions({
                    kind: e.target.value as keyof typeof postTypes,
                    spoiler: options.spoiler,
                  })
                }
              >
                {Object.entries(postTypes).map(([key, [label]]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={postTypes[kind][1]}
              rows={2}
              maxLength={MAX_CHARACTERS}
              disabled={isLoading}
              aria-label="Post to your wall"
              className="w-full resize-none bg-transparent border-0 outline-none font-body text-[17px] sm:text-[19px] text-ns-ink placeholder:text-ns-ink-muted py-1.5 leading-relaxed disabled:opacity-50"
            />

            <DiscoveryFields
              owner={currentUser.uid}
              content={content}
              value={options}
              change={setOptions}
              wall
            />
          </fieldset>
          <div className="flex items-center gap-3 justify-between sm:justify-end border-t border-ns-border pt-3 mt-1">
            {/* min-w-0 + truncate: the longest audience phrase would otherwise
                push the button off a narrow row rather than give way to it. */}
            <span className="min-w-0 truncate font-ui text-[12px] sm:text-[12.5px] text-ns-ink-muted">
              Public · Replies: {audienceLabel}
            </span>
            <button
              type="submit"
              disabled={!ready(options) || !content.trim() || isLoading}
              className="shrink-0 bg-ns-accent text-white font-ui text-sm font-bold px-5 py-[9px] sm:px-[22px] rounded-full hover:bg-ns-accent-hover transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isLoading ? "Posting…" : "Post"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
};

export default WallComposer;
