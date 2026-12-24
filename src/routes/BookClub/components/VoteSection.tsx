import { useState } from "react";
import { Check } from "lucide-react";
import { useAuthIdentity } from "@novelsync/platform-auth";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { useBookClubCache } from "@/hooks/queries/useBookClubQueries";
import { tallyVotes, withPollClosed, withVote } from "@/lib/bookClubDetail";
import { formatDay } from "@/lib/clubSchedule";
import { IBookOfTheMonth, IClub, IPoll } from "@/types/IClub";
import { bookClubRepo } from "../bookClubRepo";
import ClubBookCover from "./ClubBookCover";

/** The open vote on the club's next book. Renders nothing without one. */
const VoteSection = ({
  club,
  isCreator,
}: {
  club: IClub;
  isCreator: boolean;
}) => {
  const { uid } = useAuthIdentity();
  const updateClubCache = useBookClubCache(club.id);
  const [pendingVotes, setPendingVotes] = useState<Record<string, number>>({});
  const [adopting, setAdopting] = useState<{
    poll: IPoll;
    book: IBookOfTheMonth;
  } | null>(null);
  const [closing, setClosing] = useState<IPoll | null>(null);

  const activePolls = (club.polls ?? []).filter((poll) => poll.isActive);

  const handleVote = async (pollId: string, optionIndex: number) => {
    if (!uid) return;
    setPendingVotes((prev) => ({ ...prev, [pollId]: optionIndex }));
    try {
      await bookClubRepo.voteOnPoll(club.id, pollId, uid, optionIndex);
      await updateClubCache((cached) =>
        withVote(cached, pollId, uid, optionIndex),
      );
    } catch (error) {
      console.error("Failed to vote:", error);
      toast.error("We couldn't save your vote. Please try again.");
    }
    setPendingVotes((prev) => {
      if (prev[pollId] !== optionIndex) return prev;
      const { [pollId]: _settled, ...rest } = prev;
      return rest;
    });
  };

  const closePoll = async (pollId: string) => {
    await bookClubRepo.closePoll(club.id, pollId);
    await updateClubCache((cached) => withPollClosed(cached, pollId));
  };

  const handleAdopt = async () => {
    if (!adopting) return;
    try {
      await updateClubCache(
        await bookClubRepo.updateBookOfTheMonth(club.id, adopting.book),
      );
      await closePoll(adopting.poll.id);
    } catch (error) {
      console.error("Failed to adopt the winner:", error);
      toast.error("We couldn't change the book. Please try again.");
      return false;
    }
  };

  const handleClose = async () => {
    if (!closing) return;
    try {
      await closePoll(closing.id);
    } catch (error) {
      console.error("Failed to close the vote:", error);
      toast.error("We couldn't close the vote. Please try again.");
      return false;
    }
  };

  if (activePolls.length === 0) return null;

  return (
    <div className="space-y-8">
      {activePolls.map((poll) => {
        const pending = pendingVotes[poll.id];
        const ownVote = pending ?? (uid ? poll.votes[uid] : undefined);
        const hasVoted = ownVote !== undefined;
        const { counts, total, leaders } = tallyVotes(poll, uid, pending);

        return (
          <section key={poll.id}>
            <h2 className="font-heading text-xl text-ns-ink">
              {poll.question}
            </h2>
            <p className="mb-2 font-ui text-sm text-ns-ink-muted">
              {total} {total === 1 ? "vote" : "votes"}
              {poll.endDate && `, ends ${formatDay(poll.endDate)}`}
            </p>

            <ul className="divide-y divide-ns-border">
              {poll.options.map((option, index) => {
                const isOwn = ownVote === index;
                const info = option.bookData?.volumeInfo;
                return (
                  <li key={index}>
                    <button
                      type="button"
                      onClick={() => handleVote(poll.id, index)}
                      aria-pressed={isOwn}
                      className="group flex w-full items-center gap-3 py-3 text-left"
                    >
                      <ClubBookCover
                        title={info?.title ?? option.text}
                        authors={info?.authors}
                        thumbnail={info?.imageLinks?.thumbnail}
                        size="tiny"
                        className="w-8"
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block truncate font-ui text-sm transition-colors group-hover:text-ns-accent ${
                            isOwn ? "font-semibold text-ns-ink" : "text-ns-ink"
                          }`}
                        >
                          {option.text}
                        </span>
                        {!!info?.authors?.length && (
                          <span className="block truncate font-ui text-xs text-ns-ink-muted">
                            {info.authors.join(", ")}
                          </span>
                        )}
                      </span>
                      {isOwn && (
                        <Check
                          size={15}
                          aria-label="Your vote"
                          className="shrink-0 text-ns-accent"
                        />
                      )}
                      <span className="shrink-0 font-ui text-sm tabular-nums text-ns-ink-secondary">
                        {hasVoted ? counts[index] : "Vote"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            {isCreator && (
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                {leaders.map((index) => {
                  const book = poll.options[index].bookData;
                  return (
                    book && (
                      <button
                        key={index}
                        type="button"
                        onClick={() => setAdopting({ poll, book })}
                        className="font-ui text-sm text-ns-accent hover:underline"
                      >
                        Read “{book.volumeInfo.title}” next
                      </button>
                    )
                  );
                })}
                <button
                  type="button"
                  onClick={() => setClosing(poll)}
                  className="font-ui text-sm text-ns-ink-muted hover:text-ns-ink hover:underline"
                >
                  Close vote
                </button>
              </div>
            )}
          </section>
        );
      })}

      <ConfirmDialog
        open={adopting !== null}
        onOpenChange={(open) => !open && setAdopting(null)}
        title="Make this the club's book?"
        description={`“${adopting?.book.volumeInfo.title}” becomes the current book and the vote closes. Members' chapters and the reading pace stay as they are, so update the pace for the new book.`}
        confirmLabel="Change book"
        onConfirm={handleAdopt}
      />
      <ConfirmDialog
        open={closing !== null}
        onOpenChange={(open) => !open && setClosing(null)}
        title="Close this vote?"
        description="Members can no longer vote, and the current book stays."
        confirmLabel="Close vote"
        onConfirm={handleClose}
      />
    </div>
  );
};

export default VoteSection;
