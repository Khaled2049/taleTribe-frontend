import { DiscoveryFields } from "./DiscoveryFields";
import { NoteOptions, type NoteExtras } from "./NoteOptions";
import React, { useState } from "react";

interface SignGuestbookFormProps {
  initialStory?: NoteExtras["story"];
  ownerId: string;
  ownerUsername: string;
  onSubmit: (content: string, options: NoteExtras) => Promise<void>;
  isLoading?: boolean;
}

const SignGuestbookForm: React.FC<SignGuestbookFormProps> = ({
  ownerId,
  ownerUsername,
  initialStory,
  onSubmit,
  isLoading = false,
}) => {
  const [options, setOptions] = useState<NoteExtras>({ story: initialStory });
  const defaultKind = initialStory ? "appreciation" : "note";
  const [kind, setKind] = useState<NoteExtras["kind"]>(defaultKind);
  const [content, setContent] = useState("");
  const maxCharacters = 280;

  const needsStory = kind === "recommendation" && !options.story;
  const submitEntry = async () => {
    if (needsStory || !content.trim() || isLoading) return;
    try {
      await onSubmit(content.trim(), { ...options, kind });
      setKind(defaultKind);
      setOptions({});
      setContent("");
    } catch (error) {
      console.error("Error in form submission:", error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    await submitEntry();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitEntry();
    }
  };

  const remainingChars = maxCharacters - content.length;
  const isNearLimit = remainingChars < 20;
  const isOverLimit = remainingChars < 0;

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-ns-elevated border border-ns-border rounded-ns-lg px-[22px] py-5 mb-7"
    >
      <p className="font-ui text-[13px] text-ns-ink-muted mb-2">
        Leave a note for{" "}
        <span className="font-bold text-ns-ink">@{ownerUsername}</span>.
      </p>

      <div
        role="group"
        aria-label="Choose note type"
        className="flex flex-wrap gap-x-4 gap-y-1 font-ui text-sm mb-3"
      >
        {(
          [
            "note",
            "question",
            "appreciation",
            ...(initialStory ? [] : (["recommendation"] as const)),
          ] as const
        ).map((value) => (
          <button
            key={value}
            type="button"
            disabled={isLoading}
            aria-pressed={kind === value}
            className="text-ns-ink-secondary aria-pressed:text-ns-accent aria-pressed:underline underline-offset-4"
            onClick={() => setKind(value)}
          >
            {value === "note"
              ? "Note"
              : value === "question"
                ? "Question"
                : value === "recommendation"
                  ? "Recommend"
                  : "Appreciation"}
          </button>
        ))}
      </div>
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={
          kind === "question"
            ? "What would you like to ask the author?"
            : kind === "appreciation"
              ? "Which moment stayed with you?"
              : kind === "recommendation"
                ? "Why would this reader enjoy the story?"
                : "Sign the guestbook…"
        }
        rows={2}
        maxLength={maxCharacters}
        disabled={isLoading}
        aria-label="Guestbook entry"
        className="
          w-full resize-none bg-transparent border-0 outline-none
          font-body text-ns-ink placeholder:text-ns-ink-muted
          text-[19px] leading-relaxed min-h-[44px]
          disabled:opacity-50
        "
      />

      {initialStory ? (
        <NoteOptions
          ownerId={ownerId}
          value={options}
          onChange={setOptions}
          disabled={isLoading}
        />
      ) : (
        <fieldset disabled={isLoading} className="min-w-0">
          <DiscoveryFields
            owner={ownerId}
            content={content}
            value={{ ...options, kind }}
            change={setOptions}
          />
        </fieldset>
      )}
      <div className="flex items-center justify-between gap-3 mt-3 pt-3 border-t border-ns-border">
        <span
          className={`font-ui text-[13px] tabular-nums ${
            isOverLimit
              ? "text-ns-destructive font-semibold"
              : isNearLimit
                ? "text-ns-destructive"
                : "text-ns-ink-muted"
          }`}
        >
          {content.length} / {maxCharacters}
        </span>

        <div className="flex items-center gap-3">
          <span className="font-ui text-[12.5px] text-ns-ink-muted">
            Public note
          </span>
          <button
            type="submit"
            disabled={needsStory || !content.trim() || isLoading || isOverLimit}
            className="
              inline-flex items-center px-5 py-[9px]
              bg-ns-accent text-white rounded-full
              font-ui text-sm font-bold
              hover:bg-ns-accent-hover
              transition-colors duration-200
              disabled:opacity-40 disabled:cursor-not-allowed
            "
          >
            {isLoading ? "Signing…" : "Sign"}
          </button>
        </div>
      </div>
    </form>
  );
};

export default SignGuestbookForm;
