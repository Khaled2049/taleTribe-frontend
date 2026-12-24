import { describe, expect, it } from "vitest";
import type { IReadingSchedule } from "@/types/IClub";
import {
  buildChapters,
  formatDay,
  nearbyChapters,
  pacingSentence,
  weekTarget,
} from "@/lib/clubSchedule";

const schedule = (
  type: IReadingSchedule["pacing"]["type"],
  value: number,
  total: number,
  startDate = "2026-01-05",
): IReadingSchedule => ({
  startDate,
  pacing: { type, value },
  chapters: buildChapters(startDate, { type, value }, total),
  totalChapters: total,
});

const on = (year: number, month: number, day: number) =>
  new Date(year, month - 1, day, 21, 30);

describe("buildChapters", () => {
  const dates = (s: IReadingSchedule) => s.chapters.map((c) => c.scheduledDate);

  it("spreads chapters across the week", () => {
    expect(dates(schedule("chapters-per-week", 2, 3))).toEqual([
      "2026-01-05",
      "2026-01-08",
      "2026-01-12",
    ]);
  });

  it("honours the value of a custom, weeks-per-chapter pace", () => {
    expect(dates(schedule("custom", 2, 2))).toEqual([
      "2026-01-05",
      "2026-01-19",
    ]);
  });
});

describe("formatDay", () => {
  it("shows the stored calendar day whatever the time zone", () => {
    expect(formatDay("2026-01-05")).toBe("Jan 5");
  });
});

describe("weekTarget", () => {
  const twoAWeek = schedule("chapters-per-week", 2, 6);

  it("has no target without a schedule", () => {
    expect(weekTarget(undefined)).toBeNull();
  });

  it("waits for a schedule that has not started", () => {
    expect(weekTarget(twoAWeek, on(2026, 1, 4))).toEqual({
      status: "upcoming",
      startsOn: "2026-01-05",
    });
  });

  it("covers the whole week from its first day to its last", () => {
    const week = { status: "reading", chapter: 2, by: "2026-01-11" };
    expect(weekTarget(twoAWeek, on(2026, 1, 5))).toEqual(week);
    expect(weekTarget(twoAWeek, on(2026, 1, 11))).toEqual(week);
    expect(weekTarget(twoAWeek, on(2026, 1, 12))).toMatchObject({ chapter: 4 });
  });

  it("holds the last chapter through a week with nothing new", () => {
    const slow = schedule("chapters-per-days", 14, 3);
    expect(weekTarget(slow, on(2026, 1, 13))).toMatchObject({ chapter: 1 });
  });

  it("finishes once the last chapter's week has passed", () => {
    expect(weekTarget(twoAWeek, on(2026, 1, 25))).toMatchObject({ chapter: 6 });
    expect(weekTarget(twoAWeek, on(2026, 1, 26))).toEqual({
      status: "finished",
    });
  });
});

describe("nearbyChapters", () => {
  const long = schedule("chapters-per-week", 1, 20);
  const numbers = (today: Date) =>
    nearbyChapters(long, weekTarget(long, today)).map((c) => c.chapterNumber);

  it("centres on this week and stays inside the book", () => {
    expect(numbers(on(2026, 1, 1))).toEqual([1, 2, 3, 4, 5]);
    expect(numbers(on(2026, 3, 9))).toEqual([8, 9, 10, 11, 12]);
    expect(numbers(on(2027, 1, 1))).toEqual([16, 17, 18, 19, 20]);
  });

  it("returns every chapter of a short book", () => {
    const short = schedule("chapters-per-week", 1, 3);
    expect(nearbyChapters(short, null)).toHaveLength(3);
  });
});

describe("pacingSentence", () => {
  it("reads naturally in the singular and plural", () => {
    const today = on(2026, 1, 10);
    expect(pacingSentence(schedule("chapters-per-week", 1, 2), today)).toBe(
      "1 chapter a week, started Jan 5",
    );
    expect(pacingSentence(schedule("chapters-per-days", 3, 2), today)).toBe(
      "A chapter every 3 days, started Jan 5",
    );
    expect(pacingSentence(schedule("custom", 1, 2), on(2026, 1, 1))).toBe(
      "A chapter every week, starts Jan 5",
    );
  });
});
