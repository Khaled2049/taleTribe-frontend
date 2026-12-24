import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { OWNER_STORY_PAGE_SIZE } from "@/hooks/queries/ownerStories";

export function ShelfPager({
  page,
  total,
  onPage,
  busy = false,
}: {
  page: number;
  total: number;
  onPage: (page: number) => void;
  busy?: boolean;
}) {
  const pages = Math.ceil(total / OWNER_STORY_PAGE_SIZE);
  if (pages < 2) return null;
  const start = page * OWNER_STORY_PAGE_SIZE;
  const button =
    "inline-flex h-9 items-center gap-1 rounded-ns px-2 font-medium hover:bg-ns-surface-hover disabled:opacity-40 disabled:hover:bg-transparent";
  return (
    <nav
      aria-label="Shelf pages"
      className="flex items-center justify-center gap-2 border-t border-ns-border pt-4 font-ui text-sm tabular-nums sm:justify-between"
    >
      <span className="hidden text-xs text-ns-ink-secondary sm:block">
        {start + 1}–{Math.min(start + OWNER_STORY_PAGE_SIZE, total)} of {total}{" "}
        stories
      </span>
      <div className="flex items-center gap-3">
        <button
          className={button}
          onClick={() => onPage(page - 1)}
          disabled={busy || page === 0}
        >
          <ChevronLeft size={15} />
          Previous
        </button>
        <span aria-live="polite" className="text-xs text-ns-ink-secondary">
          {busy ? "Loading…" : `Page ${page + 1} of ${pages}`}
        </span>
        <button
          className={button}
          onClick={() => onPage(page + 1)}
          disabled={busy || page + 1 >= pages}
        >
          Next
          <ChevronRight size={15} />
        </button>
      </div>
    </nav>
  );
}

// Reading, saved, and followed collections arrive as arrays.
export function ShelfList<T>({
  items,
  children,
}: {
  items: T[];
  children: (items: T[]) => ReactNode;
}) {
  const [requested, setPage] = useState(0);
  const page = Math.min(
    requested,
    Math.max(0, Math.ceil(items.length / OWNER_STORY_PAGE_SIZE) - 1),
  );
  const start = page * OWNER_STORY_PAGE_SIZE;
  return (
    <>
      {children(items.slice(start, start + OWNER_STORY_PAGE_SIZE))}
      <ShelfPager page={page} total={items.length} onPage={setPage} />
    </>
  );
}
