import { useState } from "react";
import {
  formatDay,
  nearbyChapters,
  pacingSentence,
  weekTarget,
} from "@/lib/clubSchedule";
import { IClub, IReadingProgress } from "@/types/IClub";

interface ScheduleSectionProps {
  club: IClub;
  uid: string | null;
  isCreator: boolean;
  progress: IReadingProgress[];
  nameOf: (userId: string) => string | undefined;
  onEdit: () => void;
}

const headingClass = "mb-3 font-ui text-sm font-semibold text-ns-ink";

const ScheduleSection = ({
  club,
  uid,
  isCreator,
  progress,
  nameOf,
  onEdit,
}: ScheduleSectionProps) => {
  const [showAll, setShowAll] = useState(false);
  const schedule = club.readingSchedule?.chapters.length
    ? club.readingSchedule
    : undefined;
  const target = weekTarget(schedule);
  const nearby = schedule ? nearbyChapters(schedule, target) : [];
  const shown = schedule && showAll ? schedule.chapters : nearby;

  const reading = progress
    .filter((p) => p.currentChapter > 0)
    .sort((a, b) => b.currentChapter - a.currentChapter);
  const furthest = Math.max(
    1,
    schedule?.totalChapters ?? club.bookOfTheMonth?.totalChapters ?? 0,
    ...reading.map((p) => p.currentChapter),
  );

  return (
    <div className="space-y-10">
      <section>
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <p className="font-ui text-sm text-ns-ink-secondary">
            {schedule ? pacingSentence(schedule) : "No reading pace set yet."}
          </p>
          {isCreator && (
            <button
              type="button"
              onClick={onEdit}
              className="shrink-0 font-ui text-sm text-ns-accent hover:underline"
            >
              {schedule ? "Edit" : "Set the pace"}
            </button>
          )}
        </div>

        {schedule && (
          <>
            <ol className="divide-y divide-ns-border">
              {shown.map((chapter) => {
                const isTarget =
                  target?.status === "reading" &&
                  target.chapter === chapter.chapterNumber;
                return (
                  <li
                    key={chapter.chapterNumber}
                    aria-current={isTarget || undefined}
                    className={`flex items-baseline justify-between gap-4 py-2.5 font-ui text-sm ${
                      isTarget
                        ? "font-semibold text-ns-ink"
                        : "text-ns-ink-secondary"
                    }`}
                  >
                    <span>
                      Chapter {chapter.chapterNumber}
                      {chapter.chapterTitle && `: ${chapter.chapterTitle}`}
                      {isTarget && (
                        <span className="ml-2 font-normal text-ns-accent">
                          This week’s goal
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatDay(chapter.scheduledDate)}
                    </span>
                  </li>
                );
              })}
            </ol>
            {schedule.chapters.length > nearby.length && (
              <button
                type="button"
                onClick={() => setShowAll(!showAll)}
                className="mt-3 font-ui text-sm text-ns-accent hover:underline"
              >
                {showAll
                  ? "Show fewer"
                  : `Show all ${schedule.chapters.length} chapters`}
              </button>
            )}
          </>
        )}
      </section>

      {reading.length > 0 && (
        <section>
          <h3 className={headingClass}>Where everyone is</h3>
          <ul className="space-y-3">
            {reading.map((p) => {
              const isViewer = p.userId === uid;
              return (
                <li
                  key={p.userId}
                  className="grid grid-cols-[7rem_1fr_auto] items-center gap-3 font-ui text-sm"
                >
                  <span
                    className={`truncate ${isViewer ? "font-semibold text-ns-ink" : "text-ns-ink-secondary"}`}
                  >
                    {isViewer
                      ? "You"
                      : nameOf(p.userId) || p.username || "Reader"}
                  </span>
                  <span className="h-1 overflow-hidden rounded-full bg-ns-border">
                    <span
                      className={`block h-full rounded-full ${isViewer ? "bg-ns-accent" : "bg-ns-ink-muted"}`}
                      style={{
                        width: `${(p.currentChapter / furthest) * 100}%`,
                      }}
                    />
                  </span>
                  <span className="tabular-nums text-ns-ink-muted">
                    Ch. {p.currentChapter}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
};

export default ScheduleSection;
