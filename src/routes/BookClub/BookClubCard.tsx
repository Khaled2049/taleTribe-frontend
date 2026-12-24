import { Link } from "react-router-dom";
import { Users } from "lucide-react";
import { IClubSummary } from "@/types/IClub";
import { CLUB_CAPACITY } from "@/lib/bookClubList";
import ClubBookCover from "./components/ClubBookCover";
import { prefetchBookClub, preloadBookClubCode } from "./prefetchBookClub";

interface BookClubCardProps {
  club: IClubSummary;
  joined: boolean;
}

const BookClubCard = ({ club, joined }: BookClubCardProps) => {
  const { book } = club;
  const isFull = !joined && club.memberCount >= CLUB_CAPACITY;
  const byline = book?.authors.length ? ` by ${book.authors.join(", ")}` : "";
  const detail = joined
    ? club.meetUp && `Meetup: ${club.meetUp}`
    : club.description;

  return (
    <li>
      <Link
        to={`/book-clubs/${club.id}`}
        // Hovering warms only the page code; the club itself is read on press,
        // so a sweep of the pointer does not fetch every club it crosses.
        onMouseEnter={preloadBookClubCode}
        onPointerDown={() => void prefetchBookClub(club.id)}
        className="group flex items-center gap-4 py-4"
      >
        {book ? (
          <ClubBookCover
            title={book.title}
            authors={book.authors}
            thumbnail={book.thumbnail}
            size="tiny"
            className="w-11"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex aspect-[2/3] w-11 shrink-0 items-center justify-center rounded-ns border border-dashed border-ns-border text-ns-ink-muted"
          >
            <Users size={16} />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-heading text-xl leading-snug text-ns-ink transition-colors group-hover:text-ns-accent">
            {club.name}
          </span>
          <span className="block truncate font-ui text-sm text-ns-ink-secondary">
            {book ? `Reading ${book.title}${byline}` : "Choosing a book"}
          </span>
          {detail && (
            <span className="block truncate font-ui text-sm text-ns-ink-muted">
              {detail}
            </span>
          )}
        </span>
        <span className="shrink-0 font-ui text-sm text-ns-ink-muted">
          {isFull
            ? "Full"
            : `${club.memberCount} ${club.memberCount === 1 ? "member" : "members"}`}
        </span>
      </Link>
    </li>
  );
};

export default BookClubCard;
