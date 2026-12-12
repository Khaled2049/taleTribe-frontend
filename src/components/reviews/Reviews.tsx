import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuthIdentity } from "@novelsync/platform-auth";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  guestbookRepo,
  reviewRepo,
  type Review,
  type ReviewReply,
  type Story,
} from "@novelsync/story-data-client";
import { toast } from "sonner";
import { SUPPORT_EMAIL } from "@/config/legal";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { ReviewButton } from "./ReviewEditor";

const action =
  "text-sm font-ui text-ns-ink-secondary underline underline-offset-4 hover:text-ns-accent";
function Moderation({
  review,
  reply,
}: {
  review: Review;
  reply?: ReviewReply;
}) {
  const { uid, isAdmin } = useAuthIdentity();
  const own = uid === (reply?.authorId ?? review.reviewerId);
  const [confirm, setConfirm] = useState(false);
  const client = useQueryClient();
  const remove = useMutation({
    mutationFn: () => reviewRepo.remove(review, reply?.id, !own && isAdmin),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["reviews"] });
      void client.invalidateQueries({ queryKey: ["guestbook"] });
      void client.invalidateQueries({
        queryKey: ["guestbook-settings", review.ownerId],
      });
      toast.success(reply ? "Reply deleted" : "Review deleted");
    },
    onError: () => toast.error("Couldn’t delete this. Refresh and try again."),
  });
  const label = (own ? "Delete " : "Moderate ") + (reply ? "reply" : "review");
  const report =
    window.location.origin +
    "/story/" +
    review.story.id +
    "\nReview ID " +
    review.id +
    (reply ? "\nReply ID " + reply.id : "") +
    "\nPlease describe the issue:\n";
  return (
    <>
      {!own && (
        <a
          className={action}
          onClick={() => guestbookRepo.recordEvent("report-click")}
          href={`mailto:${SUPPORT_EMAIL}?subject=Story%20review%20report&body=${encodeURIComponent(report)}`}
        >
          Report by email
        </a>
      )}
      {(own || isAdmin) && (
        <button className={action} onClick={() => setConfirm(true)}>
          {label}
        </button>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={reply ? "Delete this reply?" : "Delete this review everywhere?"}
        description={
          reply
            ? "This permanently removes the reply from the discussion."
            : "The story, profile and guestbook will lose this review and all its replies. This cannot be undone."
        }
        confirmLabel="Delete permanently"
        variant="danger"
        isLoading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </>
  );
}

function Discussion({ review }: { review: Review }) {
  const { uid } = useAuthIdentity();
  const client = useQueryClient();
  const [body, setBody] = useState("");
  const list = useInfiniteQuery({
    queryKey: ["reviews", "discussion", review.id],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => reviewRepo.replies(review.id, pageParam),
    getNextPageParam: (page) => page.nextCursor,
  });
  const reply = useMutation({
    mutationFn: () => reviewRepo.reply(review.id, body),
    onSuccess: () => {
      setBody("");
      void client.invalidateQueries({ queryKey: ["reviews"] });
      void client.invalidateQueries({ queryKey: ["guestbook"] });
    },
  });
  return (
    <div className="border-l-2 border-ns-border pl-4 mt-4 space-y-4">
      {uid ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!reply.isPending) reply.mutate();
          }}
        >
          <textarea
            aria-label="Reply to review"
            placeholder="Join the discussion…"
            className="w-full bg-ns-surface p-3 rounded-ns text-ns-ink font-body"
            rows={2}
            maxLength={1500}
            value={body}
            disabled={reply.isPending}
            onChange={(e) => setBody(e.target.value)}
          />
          <button className={action} disabled={!body.trim() || reply.isPending}>
            Post reply
          </button>
          {reply.isError && (
            <p role="alert">Couldn’t send your reply. Try again.</p>
          )}
        </form>
      ) : (
        <p>Sign in to reply.</p>
      )}
      {list.data?.pages
        .flatMap((page) => page.items)
        .map((item) => (
          <div key={item.id}>
            <Link
              to={`/profile/${item.authorId}`}
              className="font-ui font-semibold text-sm"
            >
              @{item.username}
            </Link>
            <p className="whitespace-pre-wrap break-words font-body my-1">
              {item.body}
            </p>
            <div className="flex gap-4">
              <Moderation review={review} reply={item} />
            </div>
          </div>
        ))}
      {list.isError && (
        <button onClick={() => list.refetch()}>Retry loading discussion</button>
      )}
      {list.hasNextPage && (
        <button
          className={action}
          disabled={list.isFetchingNextPage}
          onClick={() => list.fetchNextPage()}
        >
          Earlier replies
        </button>
      )}
    </div>
  );
}

export function ReviewCard({
  review,
  embedded = false,
  showStory = false,
}: {
  review: Review;
  embedded?: boolean;
  showStory?: boolean;
}) {
  const { uid } = useAuthIdentity();
  const [revealed, setRevealed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [discussion, setDiscussion] = useState(false);
  const hidden = review.spoiler && !revealed;
  return (
    <div className="py-4 min-w-0 break-words text-ns-ink text-left cursor-auto">
      {!embedded && (
        <div className="mb-2 font-ui text-sm text-ns-ink-secondary">
          <Link
            className="font-semibold hover:underline"
            to={`/profile/${review.reviewerId}`}
          >
            @{review.username}
          </Link>
          {showStory && (
            <>
              {" "}
              reviewed{" "}
              <Link
                className="text-ns-accent underline"
                to={`/story/${review.story.id}`}
              >
                {review.story.title}
              </Link>
            </>
          )}
          {" · "}
          {new Date(review.createdAt).toLocaleDateString()}
        </div>
      )}
      {review.spoiler && (
        <button
          type="button"
          aria-expanded={revealed}
          className={action + " mb-2"}
          onClick={() => setRevealed(!revealed)}
        >
          {hidden ? "Show review with spoilers" : "Hide spoilers"}
        </button>
      )}
      {!hidden && (
        <>
          <h3 className="text-xl font-heading mb-2">{review.headline}</h3>
          {review.progress && (
            <p className="text-sm text-ns-ink-muted mb-2">
              Read through · {review.progress}
            </p>
          )}
          <p className="font-body whitespace-pre-wrap text-lg leading-relaxed">
            {!expanded && review.body.length > 480
              ? review.body.slice(0, 480) + "…"
              : review.body}
          </p>
          {review.body.length > 480 && (
            <button className={action} onClick={() => setExpanded(!expanded)}>
              {expanded ? "Show less" : "Read full review"}
            </button>
          )}
          {review.tags.length > 0 && (
            <p className="mt-3 text-sm text-ns-ink-secondary">
              {review.tags.join(" · ")}
            </p>
          )}
        </>
      )}
      <div className="mt-3 flex items-center gap-x-4 gap-y-2 flex-wrap text-ns-accent">
        {!hidden && (
          <button
            aria-expanded={discussion}
            className={action}
            onClick={() => setDiscussion(!discussion)}
          >
            {discussion
              ? "Hide discussion"
              : `Discussion (${review.replyCount})`}
          </button>
        )}
        {uid === review.reviewerId && (
          <ReviewButton
            ownerId={review.ownerId}
            story={review.story}
            existing={review}
          />
        )}
        <Moderation review={review} />
      </div>
      {!hidden && discussion && <Discussion review={review} />}
    </div>
  );
}

export function ReviewList({
  story,
  reviewer,
}: {
  story?: Story;
  reviewer?: string;
}) {
  const filters = story ? { story: story.id } : { reviewer };
  const list = useInfiniteQuery({
    queryKey: ["reviews", "list", filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => reviewRepo.list(filters, pageParam),
    getNextPageParam: (page) => page.nextCursor,
    staleTime: 0,
  });
  const rows = list.data?.pages.flatMap((page) => page.items) ?? [];
  if (reviewer && !rows.length && !list.isError) return null;
  return (
    <section className="mt-8 mb-10 text-ns-ink" aria-label="Reader reviews">
      <div className="flex flex-wrap gap-3 items-baseline justify-between mb-3">
        <h2 className="font-heading text-2xl">Reader reviews</h2>
        {story && <ReviewButton ownerId={story.userId} story={story} />}
      </div>
      {list.isPending ? (
        <p>Loading reviews…</p>
      ) : list.isError ? (
        <button className={action} onClick={() => list.refetch()}>
          Retry loading reviews
        </button>
      ) : !rows.length ? (
        <p className="text-sm font-ui text-ns-ink-muted">
          No reviews yet. What would you tell someone deciding whether to read
          this story?
        </p>
      ) : null}
      <div className="divide-y divide-ns-border">
        {rows.map((item) => (
          <ReviewCard
            key={item.id + ":" + item.revision}
            review={item}
            showStory={!!reviewer}
          />
        ))}
      </div>
      {list.hasNextPage && (
        <button
          className={action}
          disabled={list.isFetchingNextPage}
          onClick={() => list.fetchNextPage()}
        >
          More reviews
        </button>
      )}
    </section>
  );
}
export default function StoryReviews({ story }: { story: Story }) {
  return <ReviewList story={story} />;
}
