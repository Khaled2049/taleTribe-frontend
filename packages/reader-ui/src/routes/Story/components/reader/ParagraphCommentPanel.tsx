import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { X } from "lucide-react";
import {
  paragraphCommentRepo,
  storySocialRepo,
  type Comment,
} from "@novelsync/story-data-client";
import { CommentInput } from "../../../../components/community/CommentInput.js";
import { CommentList } from "../../../../components/community/CommentList.js";
import { useReaderEnvironment, type ReaderUser } from "../../../../runtime.js";
import {
  COMMENT_PROBLEM_TEXT,
  commentWriteProblem,
} from "../../../../lib/paragraphComments.js";
import {
  useParagraphCommentCache,
  useParagraphThread,
  type ParagraphThreadTarget,
} from "../../../../hooks/queries/useParagraphCommentQueries.js";
import { READER_THEMES } from "../../constants/readerThemes.js";

type Theme = (typeof READER_THEMES)[keyof typeof READER_THEMES];

interface ParagraphCommentPanelProps {
  storyId: string;
  chapterId: string;
  target: ParagraphThreadTarget;
  theme: Theme;
  currentUser: ReaderUser | null;
  /** Comments are closed: the thread is readable, the composer is not shown. */
  readOnly?: boolean;
  /** The story's writer: may remove any comment on it. */
  isStoryOwner?: boolean;
  isAdmin?: boolean;
  focusCommentId?: string;
  onCopyLink: (commentId: string) => void;
  onClose: () => void;
}

/** A root comment with every reply below it, for the detached view. */
function threads(comments: Comment[]): Comment[][] {
  const children = new Map<string, Comment[]>();
  for (const c of comments) {
    if (!c.parentId) continue;
    children.set(c.parentId, [...(children.get(c.parentId) ?? []), c]);
  }
  const collect = (root: Comment): Comment[] => [
    root,
    ...(children.get(root.id) ?? []).flatMap(collect),
  ];
  const ids = new Set(comments.map((c) => c.id));
  // A reply whose root was deleted can't appear; a reply listed without its
  // parent (it detached separately) starts its own group.
  return comments
    .filter((c) => !c.parentId || !ids.has(c.parentId))
    .map((root) => collect({ ...root, parentId: null }));
}

export const ParagraphCommentPanel: React.FC<ParagraphCommentPanelProps> = ({
  storyId,
  chapterId,
  target,
  theme,
  currentUser,
  readOnly = false,
  isStoryOwner = false,
  isAdmin = false,
  focusCommentId,
  onCopyLink,
  onClose,
}) => {
  const { requestSignIn } = useReaderEnvironment();
  const panelRef = useRef<HTMLElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const detached = target === "detached";

  const thread = useParagraphThread(storyId, chapterId, target);
  const cache = useParagraphCommentCache(storyId, chapterId, target);
  const comments = useMemo(() => thread.data ?? [], [thread.data]);

  useEffect(() => {
    panelRef.current?.focus();
    setProblem(null);
  }, [target]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!focusCommentId || !thread.data) return;
    document
      .getElementById(`comment-${focusCommentId}`)
      ?.scrollIntoView({ block: "center" });
  }, [focusCommentId, thread.data]);

  // Every write reports its problem in the panel and rethrows, so the shared
  // comment components keep the reader's draft.
  const guarded = useCallback(
    async (write: () => Promise<void>) => {
      try {
        await write();
        setProblem(null);
      } catch (error) {
        const kind = commentWriteProblem(error);
        setProblem(COMMENT_PROBLEM_TEXT[kind]);
        if (kind === "paragraph_changed") void cache.reloadChapter();
        throw error;
      }
    },
    [cache],
  );

  const handleCreate = useCallback(
    (message: string) =>
      guarded(async () => {
        if (target === "detached") return;
        cache.upsert(
          await paragraphCommentRepo.create(
            storyId,
            chapterId,
            { paragraphIndex: target.index, anchor: target.anchor },
            message,
          ),
        );
      }),
    [guarded, cache, storyId, chapterId, target],
  );

  const handleReply = useCallback(
    (parentId: string, message: string) =>
      guarded(async () => {
        cache.upsert(
          await paragraphCommentRepo.create(
            storyId,
            chapterId,
            { parentId },
            message,
          ),
        );
      }),
    [guarded, cache, storyId, chapterId],
  );

  const handleEdit = useCallback(
    (commentId: string, message: string) =>
      guarded(async () => {
        cache.upsert(
          await storySocialRepo.updateComment(storyId, commentId, message),
        );
      }),
    [guarded, cache, storyId],
  );

  const handleDelete = useCallback(
    (commentId: string) =>
      guarded(async () => {
        const own =
          thread.data?.find((c) => c.id === commentId)?.userId ===
          currentUser?.uid;
        // An admin who is neither its author nor the writer goes through the
        // audited admin route; story-data refuses them on the ordinary one.
        if (isAdmin && !own && !isStoryOwner) {
          await storySocialRepo.adminRemoveComment(commentId);
        } else {
          await storySocialRepo.deleteComment(storyId, commentId);
        }
        await cache.remove();
      }),
    [guarded, cache, storyId, thread.data, currentUser, isAdmin, isStoryOwner],
  );

  const listProps = {
    currentUser,
    onReply: handleReply,
    onDelete: handleDelete,
    onEdit: handleEdit,
    onCopyLink: detached ? undefined : onCopyLink,
    canModerate: isStoryOwner || isAdmin,
    readOnly: readOnly || !currentUser,
    compact: true,
  };

  const count = comments.filter((c) => !c.removed).length;

  // The lg top offset is ReaderTopBar's height, so the panel sits flush under it.
  return (
    <aside
      ref={panelRef}
      data-cy="paragraph-comment-panel"
      tabIndex={-1}
      aria-label={detached ? "Comments on earlier text" : "Paragraph comments"}
      className={`fixed z-50 flex flex-col shadow-2xl border ${theme.panel} ${theme.text} ${theme.border}
        inset-x-0 bottom-0 max-h-[75vh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]
        lg:inset-x-auto lg:right-0 lg:top-[calc(45px_+_env(safe-area-inset-top))] lg:bottom-0 lg:max-h-none lg:w-[26rem] lg:rounded-none lg:border-y-0 lg:border-r-0 outline-none`}
    >
      <header
        className={`flex items-center justify-between gap-3 border-b px-4 py-1.5 ${theme.border}`}
      >
        <h2 className="font-ui text-xs font-medium uppercase tracking-wide opacity-60">
          {detached ? "On earlier text" : "Comments"}
          {count > 0 && ` · ${count}`}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close comments"
          className={`-mr-1 shrink-0 rounded p-1 opacity-70 hover:opacity-100 ${theme.hover}`}
        >
          <X size={16} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        {detached && (
          <p className="mx-2 mb-3 font-ui text-xs opacity-70">
            The passages these comments were written on have since changed.
          </p>
        )}
        {problem && (
          <p
            role="alert"
            className="mx-2 mb-3 rounded-md border border-current px-3 py-2 font-ui text-xs"
          >
            {problem}
          </p>
        )}

        {!detached && !readOnly && currentUser && (
          <CommentInput
            currentUser={currentUser}
            onSubmit={handleCreate}
            compact
          />
        )}
        {!detached && !readOnly && !currentUser && (
          <div className="mx-2 mb-4 font-ui text-sm opacity-80">
            {requestSignIn ? (
              <button
                type="button"
                onClick={requestSignIn}
                className="underline underline-offset-2"
              >
                Sign in to comment
              </button>
            ) : (
              "Sign in to comment."
            )}
          </div>
        )}

        {thread.isLoading ? (
          <p className="py-8 text-center font-ui text-xs opacity-60 animate-pulse">
            Loading comments…
          </p>
        ) : thread.isError ? (
          <p className="py-8 text-center font-ui text-xs opacity-70">
            Comments couldn't be loaded.
          </p>
        ) : detached ? (
          threads(comments).map((group) => (
            <div key={group[0].id} className="mb-6">
              {group[0].excerpt && (
                <blockquote className="mx-2 mb-1 border-l-2 border-current pl-3 text-xs italic opacity-60">
                  {group[0].excerpt}
                </blockquote>
              )}
              <CommentList comments={group} {...listProps} />
            </div>
          ))
        ) : (
          <CommentList
            comments={comments}
            emptyText="No comments on this paragraph yet."
            {...listProps}
          />
        )}
      </div>
    </aside>
  );
};
