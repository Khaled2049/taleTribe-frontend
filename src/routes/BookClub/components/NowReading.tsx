import { Link } from "react-router-dom";
import { CalendarDays, Minus, Plus, Target } from "lucide-react";
import { useChapterProgress } from "@/hooks/useChapterProgress";
import { formatDay, weekTarget } from "@/lib/clubSchedule";
import { storyPath } from "@/lib/seoPaths";
import { hasBook } from "@/utils/bookMapping";
import { IClub, IReadingProgress } from "@/types/IClub";
import ClubBookCover from "./ClubBookCover";

const ChapterStepper = ({
  clubId,
  uid,
  progress,
  totalChapters,
}: {
  clubId: string;
  uid: string;
  progress: IReadingProgress | undefined;
  totalChapters: number;
}) => {
  const { chapter, setChapter } = useChapterProgress(clubId, uid, progress);
  const stepClass =
    "flex h-9 w-9 items-center justify-center text-ns-ink-secondary transition-colors hover:text-ns-accent disabled:opacity-40 disabled:hover:text-ns-ink-secondary";

  return (
    <div className="flex items-center gap-3 font-ui text-sm text-ns-ink">
      <span className="inline-flex items-center rounded-ns border border-ns-border">
        <button
          type="button"
          onClick={() => setChapter(chapter - 1)}
          disabled={chapter <= 0}
          className={stepClass}
          aria-label="Back one chapter"
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          onClick={() => setChapter(chapter + 1)}
          disabled={totalChapters > 0 && chapter >= totalChapters}
          className={`${stepClass} border-l border-ns-border`}
          aria-label="Forward one chapter"
        >
          <Plus size={14} />
        </button>
      </span>
      <span aria-live="polite" className="tabular-nums">
        {chapter === 0
          ? "You haven’t started yet"
          : `You’re on chapter ${chapter}${totalChapters > 0 ? ` of ${totalChapters}` : ""}`}
      </span>
    </div>
  );
};

interface NowReadingProps {
  club: IClub;
  /** Set for members only; a visitor has no place to keep. */
  memberUid: string | null;
  /** `undefined` until the club's progress has loaded. */
  progress: IReadingProgress[] | undefined;
}

/** The book, where the reader is, and what the club expects next. */
const NowReading = ({ club, memberUid, progress }: NowReadingProps) => {
  const book = hasBook(club.bookOfTheMonth) ? club.bookOfTheMonth : null;
  const target = weekTarget(club.readingSchedule);
  const totalChapters =
    club.readingSchedule?.totalChapters ?? book?.totalChapters ?? 0;
  const own = progress?.find((p) => p.userId === memberUid);

  const targetLine =
    target?.status === "reading"
      ? `Read to chapter ${target.chapter} by ${formatDay(target.by)}`
      : target?.status === "upcoming"
        ? `Reading starts ${formatDay(target.startsOn)}`
        : target?.status === "finished"
          ? "The schedule is finished"
          : null;

  if (!book && !targetLine && !club.meetUp)
    return (
      <p className="font-ui text-sm text-ns-ink-secondary">
        This club hasn’t chosen a book yet.
      </p>
    );

  return (
    <div className="flex items-start gap-5 sm:gap-7">
      {book && (
        <ClubBookCover
          title={book.volumeInfo.title}
          authors={book.volumeInfo.authors}
          thumbnail={book.volumeInfo.imageLinks?.thumbnail}
          className="w-24 sm:w-32"
        />
      )}
      <div className="min-w-0 flex-1 space-y-4">
        {book && (
          <div>
            <h2 className="font-heading text-2xl leading-tight text-ns-ink sm:text-3xl">
              {book.volumeInfo.title}
            </h2>
            {!!book.volumeInfo.authors?.length && (
              <p className="mt-1 font-ui text-sm text-ns-ink-secondary">
                {book.volumeInfo.authors.join(", ")}
              </p>
            )}
          </div>
        )}

        {(targetLine || club.meetUp) && (
          <ul className="space-y-1.5 font-ui text-sm text-ns-ink">
            {targetLine && (
              <li className="flex items-start gap-2">
                <Target
                  size={15}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-ns-ink-muted"
                />
                {targetLine}
              </li>
            )}
            {club.meetUp && (
              <li className="flex items-start gap-2">
                <CalendarDays
                  size={15}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-ns-ink-muted"
                />
                <span className="min-w-0 whitespace-pre-wrap break-words">
                  Meetup: {club.meetUp}
                </span>
              </li>
            )}
          </ul>
        )}

        {book && memberUid && progress && (
          <ChapterStepper
            clubId={club.id}
            uid={memberUid}
            progress={own}
            totalChapters={totalChapters}
          />
        )}

        {book?.source === "novelsync" && book.storyId && (
          <Link
            to={storyPath(book.storyId, book.volumeInfo.title)}
            className="inline-flex h-9 items-center rounded-ns bg-ns-accent px-4 font-ui text-sm font-medium text-white transition-colors hover:bg-ns-accent-hover"
          >
            {own?.currentChapter ? "Continue reading" : "Start reading"}
          </Link>
        )}
      </div>
    </div>
  );
};

export default NowReading;
