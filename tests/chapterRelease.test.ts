import { describe, expect, it } from "vitest";
import { publishDescription } from "@/lib/chapterRelease";

const draft = (wordCount = 100) => ({ wordCount });
const released = (wordCount = 100) => ({
  wordCount,
  publishedAt: new Date("2026-10-01T00:00:00Z"),
});

describe("publishDescription", () => {
  it("releases every written chapter when the author has released none", () => {
    const text = publishDescription("Tide", [draft(), draft(), draft(0)]);
    expect(text).toContain("release 2 chapters");
    expect(text).toContain("Empty chapters stay private.");
  });

  it("leaves drafts alone once the author has released any chapter", () => {
    const text = publishDescription("Tide", [released(), draft(), draft()]);
    expect(text).toContain("with 1 chapter.");
    expect(text).toContain("2 chapters stay private.");
    expect(text).not.toContain("release 3 chapters");
  });

  it("does not mention drafts when every chapter is already released", () => {
    const text = publishDescription("Tide", [released(), released()]);
    expect(text).toContain("with 2 chapters.");
    expect(text).not.toContain("private");
  });

  it("warns when there is nothing to read", () => {
    expect(publishDescription("Tide", [draft(0)])).toContain(
      "without any chapter text?",
    );
  });

  it("states the rule where chapters are not loaded", () => {
    expect(publishDescription("Tide")).toContain(
      "all chapters with text if none are released",
    );
  });
});
