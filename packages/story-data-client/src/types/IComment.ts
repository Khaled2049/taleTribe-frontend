export interface Comment {
  id: string;
  storyId: string;
  message: string;
  userId: string;
  parentId: string | null;
  likeCount: number;
  likedByMe: boolean;
  createdAt: Date;
  updatedAt: Date;
  authorUsername: string;
  children?: Comment[];
  /** Set on a paragraph comment only. */
  chapterId?: string;
  anchor?: string;
  /** Where the comment's paragraph is in the current text; null once that text changed. */
  paragraphIndex?: number | null;
  excerpt?: string;
  /** Who removed a comment kept for its replies; its text and author are blank. */
  removed?: "author" | "owner" | "admin";
}
