import type { Review, ReviewStory } from "../repos/ReviewRepo.js";
/**
 * The repo maps every date through `new Date(...)`, so a Firestore `Timestamp`
 * can never reach a consumer. Narrowing to `Date` here is what keeps this
 * package free of a firebase import; `null | undefined` stays for the
 * optimistic rows the UI builds before the server answers.
 */
export type GuestbookDate = Date | null | undefined;

export interface IGuestbookEntry {
  id: string;
  /** Whose guestbook this entry sits in. Also the parent path segment. */
  ownerId: string;
  /** Set only on entries returned by the personal Wall feed (GuestbookRepo.listWall). */
  ownerUsername?: string;
  content: string;
  story?: { id: string; title: string; author: string; cover?: string };
  spoiler?: boolean;
  thanked?: boolean;
  kind?:
    | "note"
    | "appreciation"
    | "question"
    | "review"
    | "recommendation"
    | "reading"
    | "writing"
    | "feedback"
    | "behind"
    | "milestone"
    | "excerpt"
    | "club"
    | "list";
  discovery?: {
    community?: boolean;
    chapter?: { id: string; title: string; quote?: string };
    club?: { id: string; name: string };
    books?: ReviewStory[];
    stamp?: "quill" | "leaf" | "moon";
    signature?: string;
    reactions?: Record<string, number>;
    myReaction?: string;
  };
  review?: Review;
  createdAt: GuestbookDate;
  authorUsername: string;
  authorId: string;
  commentCount: number;
  upvoteCount: number;
  downvoteCount: number;
  userVote?: "up" | "down" | null; // Client-side only, not stored in Firestore
}
