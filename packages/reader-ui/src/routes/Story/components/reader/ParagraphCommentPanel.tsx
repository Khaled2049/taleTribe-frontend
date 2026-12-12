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
  /** The paragraph's current text, quoted at the top of the panel. */
  excerpt?: string;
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

const EXCERPT_LIMIT = 220;

function shorten(text: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > EXCERPT_LIMIT
    ? `${clean.slice(0, EXCERPT_LIMIT).replace(/\s+\S*$/, "")}…`
    : clean;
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
  excerpt,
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
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const detached = target === "detached";

  const thread = useParagraphThread(storyId, chapterId, target);
  const cache = useParagraphCommentCache(storyId, chapterId, target);
  const comments = useMemo(() => thread.data ?? [], [thread.data]);

  useEffect(() => {
    headingRef.current?.focus();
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

  const handleLike = useCallback(
    (commentId: string, liked: boolean) =>
      guarded(async () => {
        cache.upsert(
          await storySocialRepo.setCommentLike(storyId, commentId, liked),
        );
      }),
    [guarded, cache, storyId],
  );

  const listProps = {
    currentUser,
    onReply: handleReply,
    onDelete: handleDelete,
    onEdit: handleEdit,
    onLike: handleLike,
    onCopyLink: detached ? undefined : onCopyLink,
    canModerate: isStoryOwner || isAdmin,
    readOnly: readOnly || !currentUser,
  };

  return (
    <aside
      ref={panelRef}
      data-cy="paragraph-comment-panel"
      aria-label={detached ? "Comments on earlier text" : "Paragraph comments"}
      className={`fixed z-50 flex flex-col shadow-2xl border ${theme.panel} ${theme.text} ${theme.border}
        inset-x-0 bottom-0 max-h-[75vh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]
        lg:inset-x-auto lg:right-0 lg:top-[calc(4rem_+_env(safe-area-inset-top))] lg:bottom-0 lg:max-h-none lg:w-[26rem] lg:rounded-none lg:border-y-0 lg:border-r-0`}
    >
      <header
        className={`flex items-start justify-between gap-3 border-b px-5 py-4 ${theme.border}`}
      >
        <div className="min-w-0">
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="font-ui text-sm font-semibold outline-none"
          >
            {detached ? "On earlier text" : "Comments on this paragraph"}
          </h2>
          {detached ? (
            <p className="mt-1 font-ui text-xs opacity-70">
              The passages these comments were written on have since changed.
            </p>
          ) : (
            excerpt && (
              <blockquote className="mt-2 border-l-2 border-current pl-3 text-sm italic opacity-70">
                {shorten(excerpt)}
              </blockquote>
            )
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close comments"
          className={`shrink-0 rounded p-1 ${theme.hover}`}
        >
          <X size={18} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        {problem && (
          <p
            role="alert"
            className="mx-2 mb-3 rounded-md border border-current px-3 py-2 font-ui text-xs"
          >
            {problem}
          </p>
        )}

        {!detached && !readOnly && currentUser && (
          <CommentInput currentUser={currentUser} onSubmit={handleCreate} />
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
