import { labels } from "./discovery";
import React from "react";
import { WallFilter } from "@/hooks/queries/useGuestbookQueries";
import { FeedRefreshButton } from "./FeedStatus";

interface WallFiltersProps {
  kind?: keyof typeof labels;
  onKind: (kind?: keyof typeof labels) => void;
  filter: WallFilter;
  onChange: (filter: WallFilter) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

const FILTERS: { value: WallFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "following", label: "Following" },
  { value: "mine", label: "My Guestbook" },
  { value: "community", label: "Community" },
];

/**
 * A filter change swaps the query key (see useWallFeed) rather than
 * refiltering an already-loaded page — every filter still resolves to
 * `created_at DESC` server-side, so this never reorders or ranks anything.
 */
const WallFilters: React.FC<WallFiltersProps> = ({
  filter,
  kind,
  onKind,
  onChange,
  onRefresh,
  isRefreshing,
}) => {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      {FILTERS.map((f) => {
        const active = f.value === filter;
        return (
          <button
            key={f.value}
            type="button"
            onClick={() => onChange(f.value)}
            aria-pressed={active}
            className={`font-ui text-[13px] font-semibold px-[14px] py-[7px] rounded-full border transition-colors ${
              active
                ? "bg-ns-accent border-ns-accent text-white"
                : "bg-ns-bg border-ns-border text-ns-ink-secondary hover:border-ns-border-strong"
            }`}
          >
            {f.label}
          </button>
        );
      })}
      {/* Wrapped onto its own line the caption would otherwise sit flush right
          under the pills, reading as a stray fragment rather than a note. */}
      <span className="w-full sm:w-auto sm:ml-auto flex items-center gap-3 font-ui text-[12.5px] text-ns-ink-muted">
        <select
          className="bg-ns-surface text-ns-ink p-2 rounded-ns"
          aria-label="Filter by post type"
          value={kind ?? ""}
          onChange={(e) =>
            onKind(
              (e.target.value || undefined) as keyof typeof labels | undefined,
            )
          }
        >
          <option value="">All types</option>
          {Object.entries(labels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        Newest first
        <FeedRefreshButton onRefresh={onRefresh} isRefreshing={isRefreshing} />
      </span>
    </div>
  );
};

export default WallFilters;
