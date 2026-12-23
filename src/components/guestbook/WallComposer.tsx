import { DiscoveryFields } from "./DiscoveryFields";
import { postTypes, ready } from "./discovery";
import { type NoteExtras } from "./NoteOptions";
import { focusRing } from "./ComposerTools";
import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { IUser } from "@/types/IUser";
import {
  GUESTBOOK_POLICY_LABELS,
  GuestbookPolicy,
} from "@/lib/guestbookPolicy";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface WallComposerProps {
  currentUser: IUser;
  policy: GuestbookPolicy;
  onSubmit: (content: string, options: NoteExtras) => Promise<void>;
  isLoading?: boolean;
}

type Kind = keyof typeof postTypes;
const MAX_CHARACTERS = 280;
const COUNT_FROM = 40;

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
  const kind = (options.kind ?? "note") as Kind;
  const initial = (currentUser.username || "?").charAt(0).toUpperCase();
  const audienceLabel = GUESTBOOK_POLICY_LABELS[policy].audience;
  const remaining = MAX_CHARACTERS - content.length;
  const canPost = ready(options) && !!content.trim() && !isLoading;

  const submit = async () => {
    if (!canPost || content.length > MAX_CHARACTERS) return;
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

  const typeMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Post type: ${postTypes[kind][0]}`}
        className={`mr-1 inline-flex h-8 items-center gap-1 rounded-full pl-3 pr-2 font-ui text-[13px] font-semibold text-ns-ink-secondary transition-colors hover:bg-ns-surface hover:text-ns-ink data-[state=open]:bg-ns-surface ${focusRing}`}
      >
        {postTypes[kind][0]}
        <ChevronDown size={14} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        <DropdownMenuRadioGroup
          value={kind}
          onValueChange={(next) =>
            setOptions({ kind: next as Kind, spoiler: options.spoiler })
          }
        >
          {Object.entries(postTypes).map(([key, [label]]) => (
            <DropdownMenuRadioItem key={key} value={key}>
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const footer = (
    <>
      {remaining <= COUNT_FROM ? (
        <span
          className={`font-ui text-xs tabular-nums ${
            remaining <= 10 ? "text-ns-destructive" : "text-ns-ink-muted"
          }`}
          aria-live="polite"
        >
          {remaining}
        </span>
      ) : (
        <span className="hidden truncate font-ui text-xs text-ns-ink-muted md:inline">
          Replies from {audienceLabel}
        </span>
      )}
      <button
        type="submit"
        disabled={!canPost}
        className={`shrink-0 rounded-full bg-ns-accent px-5 py-2 font-ui text-sm font-bold text-white transition-colors hover:bg-ns-accent-hover disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
      >
        {isLoading ? "Posting…" : "Post"}
      </button>
    </>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="rounded-ns-xl border border-ns-border bg-ns-elevated px-4 pb-3 pt-3.5 transition-colors focus-within:border-ns-border-strong sm:px-5"
    >
      <div className="flex gap-3.5">
        <div
          aria-hidden="true"
          className="mt-0.5 hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ns-ink font-ui text-sm font-bold text-ns-bg sm:flex"
        >
          {initial}
        </div>
        <fieldset disabled={isLoading} className="min-w-0 flex-1">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={postTypes[kind][1]}
            rows={2}
            maxLength={MAX_CHARACTERS}
            aria-label="Post to your wall"
            className="block w-full resize-none border-0 bg-transparent p-0 pt-1 font-body text-[19px] leading-relaxed text-ns-ink outline-none placeholder:text-ns-ink-muted focus:ring-0 disabled:opacity-50"
          />
          <DiscoveryFields
            owner={currentUser.uid}
            value={options}
            change={setOptions}
            wall
            leading={typeMenu}
            trailing={footer}
          />
        </fieldset>
      </div>
    </form>
  );
};

export default WallComposer;
