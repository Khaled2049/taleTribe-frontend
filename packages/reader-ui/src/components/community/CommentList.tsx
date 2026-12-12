// CommentList.tsx
import React from "react";
import { Comment as CommentType } from "@novelsync/story-data-client";
import { Comment } from "./Comment.js";
import { ReaderUser } from "../../runtime.js";

interface CommentListProps {
  comments: CommentType[];
  currentUser: ReaderUser | null;
  onReply: (parentId: string, message: string) => Promise<void>;
  onDelete: (commentId: string) => Promise<void>;
  onEdit: (commentId: string, newMessage: string) => Promise<void>;
  onLike?: (commentId: string, liked: boolean) => Promise<void>;
  onCopyLink?: (commentId: string) => void;
  canModerate?: boolean;
  readOnly?: boolean;
  compact?: boolean;
  emptyText?: string;
}

export const CommentList: React.FC<CommentListProps> = React.memo(
  ({
    comments,
    currentUser,
    onReply,
    onDelete,
    onEdit,
    onLike,
    onCopyLink,
    canModerate,
    readOnly,
    compact,
    emptyText = "No comments yet",
  }) => {
    const topLevelComments = comments.filter((comment) => !comment.parentId);

    return (
      <div className="space-y-4">
        {topLevelComments.map((comment) => (
          <Comment
            key={comment.id}
            comment={comment}
            allComments={comments}
            currentUser={currentUser}
            onReply={onReply}
            onDelete={onDelete}
            onEdit={onEdit}
            onLike={onLike}
            onCopyLink={onCopyLink}
            canModerate={canModerate}
            readOnly={readOnly}
            compact={compact}
            depth={0}
          />
        ))}
        {topLevelComments.length === 0 && (
          <p className="text-gray-500 text-center">{emptyText}</p>
        )}
      </div>
    );
  },
);
