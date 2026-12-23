import { ReaderUser } from "../../runtime.js";
import { useState } from "react";
import { Textarea } from "../ui/textarea.js";
import { Button } from "../ui/button.js";
import { Send } from "lucide-react";
import { isSubmitKey } from "./enterToSubmit.js";

interface CommentInputProps {
  currentUser: ReaderUser;
  onSubmit: (message: string) => Promise<void>;
  /** For the paragraph panel: Enter posts, and a small Post button. */
  compact?: boolean;
}

export const CommentInput: React.FC<CommentInputProps> = ({
  currentUser,
  onSubmit,
  compact = false,
}) => {
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !message.trim() || submitting) return;

    setSubmitting(true);
    try {
      await onSubmit(message.trim());
      setMessage("");
    } catch (error) {
      console.error("Error adding comment:", error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={compact ? "mb-4 w-full px-2" : "mb-6 p-4 bg-opacity-50 w-full"}
    >
      <Textarea
        data-cy="comment-input"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onKeyDown={(e) => {
          if (compact && isSubmitKey(e)) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
        placeholder={
          currentUser ? "Add a comment..." : "Please login to comment"
        }
        disabled={!currentUser}
        className={`w-full p-3 rounded-lg border transition-all duration-200 resize-none
      bg-white dark:bg-gray-900
      border-gray-300 dark:border-gray-700
      text-gray-900 dark:text-gray-200
      placeholder:text-gray-500 dark:placeholder:text-gray-400
      focus:outline-none focus:ring-2
      focus:ring-dark-green dark:focus:ring-light-green
      disabled:bg-gray-100 dark:disabled:bg-gray-800
      disabled:cursor-not-allowed
    `}
        rows={compact ? 2 : 3}
      />
      {currentUser && compact && (
        <div className="mt-2 flex items-center justify-between gap-3 font-ui">
          <span className="text-xs opacity-60">
            Enter to post · Shift+Enter for a new line
          </span>
          <button
            data-cy="comment-submit"
            type="submit"
            disabled={!message.trim() || submitting}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-current px-3 py-1 text-xs font-medium opacity-80 transition-opacity hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <Send size={13} />
            Post
          </button>
        </div>
      )}
      {currentUser && !compact && (
        <Button
          data-cy="comment-submit"
          type="submit"
          disabled={!message.trim() || submitting}
          className={`mt-3 w-full py-2 text-lg font-medium flex items-center justify-center gap-2 transition-all duration-200
        ${
          !message.trim()
            ? "bg-gray-300 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed"
            : "bg-dark-green dark:bg-light-green text-white dark:text-black hover:bg-light-green dark:hover:bg-dark-green"
        }`}
        >
          <Send className="w-5 h-5" /> Post Comment
        </Button>
      )}
    </form>
  );
};
