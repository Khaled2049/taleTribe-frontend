import type { IChapterSchedule, IReadingSchedule } from "@/types/IClub";

const DAY_MS = 24 * 60 * 60 * 1000;

// Schedule dates are calendar days with no time zone. Reading them as UTC and
// formatting them as UTC keeps "2026-01-05" the 5th everywhere.
const dayOf = (isoDate: string) =>
  Math.floor(Date.parse(isoDate.slice(0, 10)) / DAY_MS);

const localDay = (date: Date) =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;

const isoOf = (day: number) =>
  new Date(day * DAY_MS).toISOString().slice(0, 10);

export function formatDay(isoDate: string): string {
  return new Date(dayOf(isoDate) * DAY_MS).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function daysPerChapter(pacing: IReadingSchedule["pacing"]): number {
  if (pacing.type === "chapters-per-week") return 7 / pacing.value;
  if (pacing.type === "chapters-per-days") return pacing.value;
  return 7 * pacing.value;
}

export function buildChapters(
  startDate: string,
  pacing: IReadingSchedule["pacing"],
  totalChapters: number,
): IChapterSchedule[] {
  const start = dayOf(startDate);
  const step = daysPerChapter(pacing);
  return Array.from({ length: totalChapters }, (_, index) => ({
    chapterNumber: index + 1,
    scheduledDate: isoOf(Math.floor(start + index * step)),
  }));
}

export function pacingSentence(
  schedule: IReadingSchedule,
  today: Date = new Date(),
): string {
  const { type, value } = schedule.pacing;
  const verb =
    dayOf(schedule.startDate) <= localDay(today) ? "started" : "starts";
  const start = `${verb} ${formatDay(schedule.startDate)}`;
  if (type === "chapters-per-week")
    return `${value} chapter${value === 1 ? "" : "s"} a week, ${start}`;
  const [count, unit] =
    type === "chapters-per-days" ? [value, "day"] : [value, "week"];
  return `A chapter every ${count === 1 ? unit : `${count} ${unit}s`}, ${start}`;
}

export type WeekTarget =
  | { status: "upcoming"; startsOn: string }
  | { status: "reading"; chapter: number; by: string }
  | { status: "finished" };

/**
 * How far the club should have read by the end of the current week, counting
 * weeks from the schedule's first day. A slow pace can leave a week with no
 * new chapter, in which case the target stays where it was.
 */
export function weekTarget(
  schedule: IReadingSchedule | undefined,
  today: Date = new Date(),
): WeekTarget | null {
  const chapters = schedule?.chapters ?? [];
  if (chapters.length === 0) return null;

  const start = dayOf(chapters[0].scheduledDate);
  const now = localDay(today);
  if (now < start)
    return { status: "upcoming", startsOn: chapters[0].scheduledDate };

  const weekStart = start + Math.floor((now - start) / 7) * 7;
  const last = chapters[chapters.length - 1];
  if (dayOf(last.scheduledDate) < weekStart) return { status: "finished" };

  const due = chapters.filter(
    (chapter) => dayOf(chapter.scheduledDate) < weekStart + 7,
  );
  return {
    status: "reading",
    chapter: due[due.length - 1].chapterNumber,
    by: isoOf(weekStart + 6),
  };
}

/** The few chapters around this week's target. */
export function nearbyChapters(
  schedule: IReadingSchedule,
  target: WeekTarget | null,
  size = 5,
): IChapterSchedule[] {
  const { chapters } = schedule;
  const center =
    target?.status === "reading"
      ? chapters.findIndex((c) => c.chapterNumber === target.chapter)
      : target?.status === "finished"
        ? chapters.length - 1
        : 0;
  const from = Math.max(
    0,
    Math.min(center - Math.floor(size / 2), chapters.length - size),
  );
  return chapters.slice(from, from + size);
}
