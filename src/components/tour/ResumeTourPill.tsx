import { Compass, X } from "lucide-react";

type Props = { onResume: () => void; onDismiss: () => void };

export function ResumeTourPill({ onResume, onDismiss }: Props) {
  return (
    <div
      role="region"
      aria-label="Paused tour"
      className="fixed bottom-5 right-5 z-50 flex items-center gap-1 rounded-full border border-ns-border bg-ns-elevated py-1 pl-1 pr-1.5 font-ui shadow-ns-lg"
    >
      <button
        type="button"
        onClick={onResume}
        className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium text-ns-ink transition-colors hover:bg-ns-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ns-accent"
      >
        <Compass className="h-4 w-4 text-ns-accent" aria-hidden />
        Resume tour
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="End tour"
        className="rounded-full p-1.5 text-ns-ink-muted transition-colors hover:bg-ns-surface-hover hover:text-ns-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ns-accent"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
