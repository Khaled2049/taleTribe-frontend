import { labels } from "./discovery";
import React from "react";
import { ChevronDown } from "lucide-react";
import { WallFilter } from "@/hooks/queries/useGuestbookQueries";
import { FeedRefreshButton } from "./FeedStatus";
import { focusRing } from "./ComposerTools";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Kind = keyof typeof labels;

interface WallFiltersProps {
  kind?: Kind;
  onKind: (kind?: Kind) => void;
  filter: WallFilter;
  onChange: (filter: WallFilter) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

const FILTERS: { value: WallFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "following", label: "Following" },
  { value: "mine", label: "Mine" },
  { value: "community", label: "Community" },
];

const ALL_TYPES = "";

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
}) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
    <div role="group" aria-label="Show posts from" className="-ml-3 flex">
      {FILTERS.map((f) => (
        <button
          key={f.value}
          type="button"
          onClick={() => onChange(f.value)}
          aria-pressed={f.value === filter}
          className={`rounded-full px-3 py-1.5 font-ui text-[13.5px] font-medium text-ns-ink-muted transition-colors hover:text-ns-ink aria-pressed:bg-ns-surface aria-pressed:font-semibold aria-pressed:text-ns-ink ${focusRing}`}
        >
          {f.label}
        </button>
      ))}
    </div>
    <div className="ml-auto flex items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Post type: ${kind ? labels[kind] : "All types"}`}
          className={`inline-flex h-8 items-center gap-1 rounded-full pl-3 pr-2 font-ui text-[13px] font-medium transition-colors hover:bg-ns-surface hover:text-ns-ink data-[state=open]:bg-ns-surface ${
            kind ? "text-ns-accent" : "text-ns-ink-muted"
          } ${focusRing}`}
        >
          {kind ? labels[kind] : "All types"}
          <ChevronDown size={14} aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuRadioGroup
            value={kind ?? ALL_TYPES}
            onValueChange={(next) =>
              onKind(next === ALL_TYPES ? undefined : (next as Kind))
            }
          >
            <DropdownMenuRadioItem value={ALL_TYPES}>
              All types
            </DropdownMenuRadioItem>
            <DropdownMenuSeparator />
            {Object.entries(labels).map(([key, label]) => (
              <DropdownMenuRadioItem key={key} value={key}>
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <FeedRefreshButton
        onRefresh={onRefresh}
        isRefreshing={isRefreshing}
        compact
      />
    </div>
  </div>
);

export default WallFilters;
