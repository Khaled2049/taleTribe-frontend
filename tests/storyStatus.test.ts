import { describe, expect, it } from "vitest";
import { formatNextChapterDate } from "@/lib/storyStatus";

const now = new Date(2026, 9, 12);

describe("formatNextChapterDate", () => {
  it("keeps the calendar day the author chose and adds year when different", () => {
    expect(formatNextChapterDate("2026-10-20", now, "en-US")).toBe(
      "October 20",
    );
    expect(formatNextChapterDate("2027-01-03", now, "en-US")).toBe(
      "January 3, 2027",
    );
    expect(formatNextChapterDate(undefined, now)).toBeNull();
    expect(formatNextChapterDate("soon", now)).toBeNull();
  });
});
