import React from "react";

interface ParagraphCommentBubbleProps {
  index: number;
  count: number;
  active: boolean;
  /** The reader theme's background class, so the tail covers the border. */
  surface: string;
  onOpen: (index: number, trigger: HTMLElement) => void;
}

const countLabel = (count: number) => (count > 99 ? "99+" : String(count));

/**
 * The count is CSS generated content from data-count, never a text node:
 * selection offsets are measured with Range.toString over the chapter, and a
 * text node here would shift every highlight after it.
 */
export const ParagraphCommentBubble: React.FC<ParagraphCommentBubbleProps> =
  React.memo(({ index, count, active, surface, onOpen }) => {
    const empty = count === 0;
    return (
      <button
        type="button"
        data-cy="paragraph-comment-bubble"
        data-tour={empty ? undefined : "reader-paragraph-comment"}
        data-count={empty ? "+" : countLabel(count)}
        aria-label={
          empty
            ? "Comment on this paragraph"
            : `${count} ${count === 1 ? "comment" : "comments"} on this paragraph`
        }
        aria-expanded={active}
        onClick={(e) => {
          e.stopPropagation();
          onOpen(index, e.currentTarget);
        }}
        onMouseDown={(e) => e.preventDefault()}
        className={[
          "absolute right-0 top-1 sm:-right-11 select-none",
          "inline-flex h-6 min-w-[1.75rem] items-center justify-center px-1.5",
          "rounded-md border border-current font-ui text-[11px] font-semibold leading-none",
          "after:content-[attr(data-count)]",
          // The tail: a small square turned 45° under the bubble's left edge.
          "before:absolute before:-bottom-[4px] before:left-1.5 before:h-2 before:w-2 before:rotate-45",
          "before:border-b before:border-r before:border-current before:bg-inherit before:content-['']",
          surface,
          "transition-opacity focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2",
          active
            ? "opacity-100"
            : empty
              ? "opacity-0 group-hover:opacity-40 [@media(hover:none)]:opacity-25"
              : "opacity-60 hover:opacity-100",
        ].join(" ")}
      />
    );
  });
