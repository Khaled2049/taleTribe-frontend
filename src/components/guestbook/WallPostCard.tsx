import { ReviewCard } from "@/components/reviews/Reviews";
import {
  useGuestbookSettings,
  useGuestbookPin,
} from "@/hooks/queries/useGuestbookSettings";
import { DiscoveryCards, Reactions } from "./DiscoveryCards";
import { labels } from "./discovery";
import { SUPPORT_EMAIL } from "@/config/legal";
import { guestbookRepo } from "@novelsync/story-data-client";
import { useQueryClient, useMutation } from "@tanstack/react-query";
import React, { useState } from "react";
import { ChevronUp, Trash2, MoreHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import { IGuestbookEntry } from "@novelsync/story-data-client";
import { IUser } from "@/types/IUser";
import { useGuestbookMutations } from "@/hooks/queries/useGuestbookMutations";
import GuestbookReplies from "./GuestbookReplies";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { formatRelativeTime } from "@/lib/relativeTime";
import { postContextLine } from "@/lib/guestbookWall";
import { toast } from "sonner";

interface WallPostCardProps {
  entry: IGuestbookEntry;
  currentUser: IUser | null;
  /**
   * Skips the computed postContextLine in favor of a fixed line. The classic
   * single-owner wall (visiting someone else's guestbook) doesn't have
   * entry.ownerUsername — that field only exists on the combined Wall feed,
   * where an entry's owner varies row to row — so the caller, which already
   * knows whose wall this is, supplies the line directly instead.
   */
  pinned?: boolean;
  contextLineOverride?: string;
}

const WallPostCard: React.FC<WallPostCardProps> = React.memo(
  ({ entry, currentUser, contextLineOverride, pinned }) => {
    const mutations = useGuestbookMutations(currentUser?.uid ?? null);
    const client = useQueryClient();
    const [revealed, setRevealed] = useState(false);
    const hidden = entry.spoiler && !revealed;
    const thanks = useMutation({
      mutationFn: () =>
        guestbookRepo.setThanks(entry.ownerId, entry.id, !entry.thanked),
      onSuccess: () => client.invalidateQueries({ queryKey: ["guestbook"] }),
      onError: () => {
        toast.error("Couldn’t update your thank you. Try again.");
      },
    });
    const replyCount = entry.commentCount || 0;
    const [repliesExpanded, setRepliesExpanded] = useState(false);
    const upvoteCount = entry.upvoteCount || 0;
    const hasUpvoted = entry.userVote === "up";
    const isTemporary = entry.id.startsWith("temp-");
    const [isVoting, setIsVoting] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

    const handleUpvote = async () => {
      if (!currentUser || isVoting || isTemporary) return;

      setIsVoting(true);

      try {
        await mutations.voteEntry(entry);
      } catch (error) {
        console.error("Error voting on guestbook entry:", error);
        toast.error("Failed to vote. Please try again.");
      } finally {
        setIsVoting(false);
      }
    };

    const handleDelete = async () => {
      if (!canDelete || isTemporary) return;

      setIsDeleting(true);
      try {
        await mutations.deleteEntry(entry);
        if (entry.review)
          void client.invalidateQueries({ queryKey: ["reviews"] });
        toast.success(
          entry.review ? "Removed from guestbook" : "Entry deleted",
        );
      } catch (error) {
        console.error("Error deleting guestbook entry:", error);
        toast.error("Failed to delete entry. Please try again.");
      } finally {
        setIsDeleting(false);
      }
    };

    const authorUsername = entry.authorUsername || "unknown";
    const initials = authorUsername.charAt(0).toUpperCase();
    const isSelfAuthor = currentUser?.uid === entry.authorId;
    const isAuthor = isSelfAuthor;
    const isOwner = currentUser?.uid === entry.ownerId;
    const settings = useGuestbookSettings(isOwner ? entry.ownerId : undefined);
    const pin = useGuestbookPin(entry.ownerId);
    const isPinned = pinned || settings.data?.pinnedId === entry.id;
    const canDelete = isAuthor || isOwner;

    const contextLine =
      contextLineOverride ??
      (currentUser
        ? postContextLine({
            viewerId: currentUser.uid,
            ownerId: entry.ownerId,
            authorId: entry.authorId,
            ownerUsername: entry.ownerUsername,
          })
        : undefined);

    const replyLabel = replyCount
      ? repliesExpanded
        ? `Hide ${replyCount} repl${replyCount === 1 ? "y" : "ies"}`
        : `${replyCount} repl${replyCount === 1 ? "y" : "ies"}`
      : repliesExpanded
        ? "Cancel"
        : "Reply";

    const handleRowClick = (e: React.MouseEvent) => {
      if (
        (e.target as HTMLElement).closest(
          "a, button, textarea, input, [role='menu'], [data-no-rowclick]",
        )
      ) {
        return;
      }
      if (window.getSelection()?.toString()) return;
      if (!entry.review && !isTemporary && !hidden) setRepliesExpanded(true);
    };

    return (
      <article
        onClick={handleRowClick}
        className="border border-ns-border rounded-ns-lg bg-ns-elevated px-5 py-[18px] cursor-pointer"
      >
        {isPinned && (
          <p className="mb-3 text-sm font-ui text-ns-accent">
            Pinned to guestbook
          </p>
        )}
        <div className="flex items-center gap-[11px]">
          <div
            className={`w-[38px] h-[38px] flex-shrink-0 rounded-full flex items-center justify-center text-white font-ui font-bold text-[15px] ${
              isSelfAuthor ? "bg-ns-ink" : "bg-ns-accent"
            }`}
          >
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-ui text-[14.5px] leading-tight">
              <Link
                to={`/profile/${entry.authorId}`}
                onClick={(e) => e.stopPropagation()}
                className="font-bold text-ns-ink no-underline hover:text-ns-accent hover:underline transition-colors"
              >
                @{authorUsername}
              </Link>
              <span className="text-ns-ink-muted">
                {" "}
                · {formatRelativeTime(entry.createdAt, { suffix: true })}
              </span>
            </div>
            {contextLine && (
              <div className="font-ui text-[12.5px] text-ns-ink-muted mt-px">
                {entry.kind && entry.kind !== "note"
                  ? labels[entry.kind] + " · "
                  : ""}
                {contextLine}
              </div>
            )}
          </div>

          {!isTemporary && (
            <DropdownMenu>
              <DropdownMenuTrigger
                className="flex-shrink-0 p-1.5 rounded-full text-ns-ink-muted hover:text-ns-ink hover:bg-ns-surface-hover transition-colors focus:outline-none disabled:opacity-40"
                disabled={isDeleting || isTemporary}
                aria-label="Entry options"
              >
                <MoreHorizontal size={18} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {isOwner && (
                  <DropdownMenuItem
                    disabled={pin.isPending || !settings.data}
                    onSelect={() =>
                      pin.mutate({ id: entry.id, pin: !isPinned })
                    }
                  >
                    {isPinned ? "Unpin entry" : "Pin to guestbook"}
                  </DropdownMenuItem>
                )}
                {isAuthor && entry.discovery?.community && (
                  <DropdownMenuItem
                    onSelect={async () => {
                      try {
                        await guestbookRepo.withdraw(entry.ownerId, entry.id);
                        await client.invalidateQueries({
                          queryKey: ["guestbook"],
                        });
                        toast.success("Removed from Community");
                      } catch {
                        toast.error("Couldn’t remove from Community");
                      }
                    }}
                  >
                    Remove from Community
                  </DropdownMenuItem>
                )}
                {!isAuthor && (
                  <DropdownMenuItem asChild>
                    <a
                      onClick={() => guestbookRepo.recordEvent("report-click")}
                      href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Guestbook report " + entry.id)}&body=${encodeURIComponent(window.location.origin + "/guestbook/" + entry.ownerId + "\nEntry " + entry.id + "\nPlease describe the issue:\n")}`}
                    >
                      Report by email
                    </a>
                  </DropdownMenuItem>
                )}
                {isOwner && !isAuthor && (
                  <DropdownMenuItem
                    onSelect={async () => {
                      try {
                        await guestbookRepo.setBlock(entry.authorId, true);
                        void client.invalidateQueries({
                          queryKey: ["guestbook", "wall"],
                        });
                        await client.invalidateQueries({
                          queryKey: ["guestbook-blocks", entry.ownerId],
                        });
                        toast.success(
                          "Posting blocked. Manage blocks in guestbook settings.",
                        );
                      } catch {
                        toast.error("Couldn’t block posting. Try again.");
                      }
                    }}
                  >
                    Block from posting
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem
                    onSelect={() => setShowDeleteConfirm(true)}
                    className="text-ns-destructive focus:text-ns-destructive"
                  >
                    <Trash2 size={14} className="mr-2" />
                    {isDeleting
                      ? "Deleting…"
                      : entry.review
                        ? "Remove from guestbook"
                        : "Delete entry"}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {(hidden || entry.review) && <DiscoveryCards entry={entry} hidden />}
        {entry.review && (
          <div data-no-rowclick>
            <ReviewCard
              key={entry.review.id + ":" + entry.review.revision}
              review={entry.review}
              embedded
            />
          </div>
        )}
        {entry.spoiler && (
          <button
            type="button"
            aria-expanded={!hidden}
            className="mt-3 text-sm font-ui font-semibold text-ns-accent"
            onClick={() => {
              setRevealed(!revealed);
              setRepliesExpanded(false);
            }}
          >
            {hidden
              ? "Show spoiler and discussion"
              : "Hide spoiler and discussion"}
          </button>
        )}
        {!entry.review && !hidden && (
          <>
            <p className="font-body text-[19px] leading-[1.5] text-ns-ink mt-3 whitespace-pre-wrap break-words [text-wrap:pretty]">
              {entry.content}
            </p>
            <DiscoveryCards entry={entry} />
            <Reactions
              entry={entry}
              enabled={!!currentUser && !isAuthor && !isTemporary}
            />

            <div className="flex items-center gap-1.5 mt-3.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleUpvote();
                }}
                disabled={!currentUser || isVoting || isTemporary}
                className={`flex items-center gap-1.5 px-3 py-[7px] rounded-full font-ui text-[13.5px] font-bold transition-colors disabled:opacity-50 ${
                  hasUpvoted
                    ? "bg-ns-accent-subtle text-ns-accent"
                    : "bg-ns-surface text-ns-ink-secondary hover:bg-ns-surface-hover"
                }`}
              >
                <ChevronUp size={15} />
                {upvoteCount}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setRepliesExpanded((prev) => !prev);
                }}
                className="px-3 py-[7px] rounded-full font-ui text-[13.5px] font-semibold text-ns-ink-secondary hover:bg-ns-surface-hover transition-colors"
                disabled={isTemporary}
                aria-expanded={repliesExpanded}
              >
                {replyLabel}
              </button>
            </div>

            {isOwner && !isAuthor && !isTemporary ? (
              <button
                className="mt-3 text-sm text-ns-accent font-ui"
                disabled={thanks.isPending}
                onClick={() => thanks.mutate()}
              >
                {entry.thanked ? "Thanked · Undo" : "Say thank you"}
              </button>
            ) : (
              entry.thanked && (
                <p className="text-sm mt-3 text-ns-ink-secondary">
                  {entry.ownerUsername
                    ? "@" + entry.ownerUsername
                    : "The guestbook owner"}{" "}
                  said thank you
                </p>
              )
            )}

            {repliesExpanded && (
              <div data-no-rowclick className="mt-3.5">
                <GuestbookReplies
                  ownerId={entry.ownerId}
                  entryId={entry.id}
                  entryAuthorId={entry.authorId}
                  currentUser={currentUser}
                  onHide={() => setRepliesExpanded(false)}
                />
              </div>
            )}
          </>
        )}
        <ConfirmDialog
          open={showDeleteConfirm}
          onOpenChange={setShowDeleteConfirm}
          title={entry.review ? "Remove from guestbook?" : "Delete entry?"}
          description={
            entry.review
              ? "The review and its discussion will remain on the story and reviewer’s profile."
              : "This entry and all its replies will be permanently deleted. This cannot be undone."
          }
          confirmLabel={entry.review ? "Remove from guestbook" : "Delete entry"}
          cancelLabel="Keep entry"
          variant="danger"
          isLoading={isDeleting}
          onConfirm={handleDelete}
        />
      </article>
    );
  },
);

WallPostCard.displayName = "WallPostCard";

export default WallPostCard;
