export function UserStoryRowSkeleton() {
  return (
    <div
      className="flex animate-pulse items-center gap-4 py-3.5"
      aria-hidden="true"
    >
      <div className="h-14 w-10 shrink-0 rounded bg-ns-surface" />
      <div className="flex-1">
        <div className="h-5 w-2/3 max-w-52 rounded bg-ns-surface" />
        <div className="mt-2 h-3 w-1/2 rounded bg-ns-surface" />
      </div>
      <div className="h-8 w-16 rounded-ns bg-ns-surface" />
    </div>
  );
}
export function UserStoriesSkeleton() {
  return (
    <div
      className="min-h-screen bg-ns-bg text-ns-ink"
      role="status"
      aria-label="Loading your stories"
    >
      <div className="mx-auto max-w-4xl px-4 pb-24 pt-7 sm:px-6 sm:pt-10">
        <div className="mb-6 flex items-center justify-between gap-3">
          <h1 className="font-heading text-3xl leading-tight sm:text-4xl">
            My Shelf
          </h1>
          <div className="h-9 w-28 rounded-ns bg-ns-surface" />
        </div>
        <div className="h-9 border-b border-ns-border" />
        <div className="divide-y divide-ns-border">
          {Array.from({ length: 5 }, (_, i) => (
            <UserStoryRowSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
