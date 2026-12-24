import { ShelfList } from "@/components/story/ShelfPager";
import { Link } from "react-router-dom";
import { useFollowedStories } from "@/hooks/queries/useFollowedStories";

export function FollowedStories({ uid }: { uid: string }) {
  const { list, toggle } = useFollowedStories(uid);
  if (list.isError)
    return (
      <button onClick={() => list.refetch()}>
        Couldn’t load followed stories. Try again
      </button>
    );
  if (list.isPending || !list.data?.length)
    return (
      <p
        role="status"
        className="py-16 text-center font-ui text-sm text-ns-ink-secondary"
      >
        {list.isPending
          ? "Loading…"
          : "Follow a story to see its updates here."}
      </p>
    );
  return (
    <section className="pt-2 text-ns-ink">
      <ShelfList items={list.data}>
        {(rows) =>
          rows.map((story) => (
            <div
              key={story.id}
              className="flex gap-3 items-center py-3 border-b border-ns-border"
            >
              <Link
                className="flex-1 min-w-0 hover:text-ns-accent"
                to={`/story/${story.id}`}
              >
                <span className="block truncate font-heading text-lg">
                  {story.title}
                </span>
                <span className="font-ui text-sm">
                  {story.author} · {story.chapters}{" "}
                  {story.chapters === 1 ? "chapter" : "chapters"}
                </span>
              </Link>
              <button
                className="font-ui text-sm text-ns-ink-secondary hover:underline"
                disabled={toggle.isPending}
                onClick={() => toggle.mutate({ id: story.id, follow: false })}
              >
                Unfollow
              </button>
            </div>
          ))
        }
      </ShelfList>
    </section>
  );
}
