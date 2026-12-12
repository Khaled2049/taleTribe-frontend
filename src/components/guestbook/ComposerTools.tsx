import type { ReactNode } from "react";
import { X } from "lucide-react";

// The ns-* colours are plain hex behind a CSS variable, so opacity modifiers
// such as ring-ns-accent/40 compile to nothing; the ring uses --ns-ring.
export const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ns-ring)]";

/** A square icon toggle for the composer toolbar; the label doubles as tooltip. */
export function ToolButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-ns-ink-muted transition-colors hover:bg-ns-surface hover:text-ns-ink aria-pressed:bg-ns-accent-subtle aria-pressed:text-ns-accent disabled:opacity-40 ${focusRing}`}
    >
      {children}
    </button>
  );
}

/** A setting that is on, shown so it can be seen and switched off in one click. */
export function Chip({
  children,
  removeLabel,
  onRemove,
}: {
  children: ReactNode;
  removeLabel: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-ns-surface py-0.5 pl-2.5 pr-1 font-ui text-xs font-medium text-ns-ink-secondary">
      {children}
      <button
        type="button"
        aria-label={removeLabel}
        onClick={onRemove}
        className={`grid h-5 w-5 place-items-center rounded-full hover:bg-ns-surface-hover hover:text-ns-ink ${focusRing}`}
      >
        <X size={12} aria-hidden="true" />
      </button>
    </span>
  );
}
