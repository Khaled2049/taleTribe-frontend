import { Compass, X } from "lucide-react";

type Props = { onStart: () => void; onDecline: () => void };

export function EditorTourOffer({ onStart, onDecline }: Props) {
  return (
    <div
      role="region"
      aria-label="Editor tour"
      className="fixed bottom-20 left-1/2 z-50 flex w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 items-start gap-3 rounded-ns-lg border border-ns-border bg-ns-elevated p-4 font-ui shadow-ns-lg"
    >
      <Compass className="mt-0.5 h-5 w-5 shrink-0 text-ns-accent" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-heading text-lg leading-tight text-ns-ink">
          New to the editor?
        </p>
        <p className="mt-1 text-sm text-ns-ink-secondary">
          A quick look at writing, your story bible, the assistant and
          publishing.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={onStart}
            className="rounded-ns bg-ns-accent px-3.5 py-1.5 text-sm font-medium text-ns-bg transition-colors hover:bg-ns-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ns-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ns-elevated"
          >
            Show me around
          </button>
          <button
            type="button"
            onClick={onDecline}
            className="rounded-ns px-3 py-1.5 text-sm text-ns-ink-secondary transition-colors hover:bg-ns-surface-hover hover:text-ns-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ns-accent"
          >
            No thanks
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={onDecline}
        aria-label="Dismiss editor tour"
        className="rounded-full p-1 text-ns-ink-muted transition-colors hover:bg-ns-surface-hover hover:text-ns-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ns-accent"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
