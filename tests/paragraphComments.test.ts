import { describe, expect, it } from "vitest";
import {
  StoryDataConflictError,
  StoryDataError,
} from "@novelsync/story-data-client";
import {
  commentLink,
  commentWriteProblem,
  paragraphBubbles,
  parseCommentLink,
} from "../packages/reader-ui/src/lib/paragraphComments";
import type { ChapterBlock } from "../packages/reader-ui/src/types/IReader";

const block = (paragraphIndex?: number): ChapterBlock => ({
  key: `b${paragraphIndex}`,
  kind: paragraphIndex === undefined ? "h2" : "p",
  start: 0,
  end: 0,
  ...(paragraphIndex === undefined ? {} : { paragraphIndex }),
});

describe("paragraphBubbles", () => {
  const blocks = [block(0), block(), block(1)];

  it("pairs every server paragraph with a rendered one", () => {
    const bubbles = paragraphBubbles(blocks, {
      paragraphs: [
        { index: 0, anchor: "a", count: 0 },
        { index: 1, anchor: "b", count: 3 },
      ],
      detachedCount: 0,
    });
    expect(bubbles?.get(1)).toEqual({ anchor: "b", count: 3 });
  });

  it("shows nothing when the paragraph counts disagree", () => {
    expect(
      paragraphBubbles(blocks, {
        paragraphs: [{ index: 0, anchor: "a", count: 1 }],
        detachedCount: 0,
      }),
    ).toBeNull();
    expect(paragraphBubbles(blocks, undefined)).toBeNull();
  });
});

describe("comment links", () => {
  const id = "0198f649-2f2e-7b5c-8d66-3b3eb71761cd";

  it("round-trips a paragraph and a comment", () => {
    expect(parseCommentLink(commentLink({ paragraph: 14 }))).toEqual({
      paragraph: 14,
    });
    expect(
      parseCommentLink(commentLink({ paragraph: 2, commentId: id })),
    ).toEqual({ paragraph: 2, commentId: id });
  });

  it("ignores other hashes", () => {
    for (const hash of ["", "#top", "#p-", "#p-1/c-nope", "#p-x"]) {
      expect(parseCommentLink(hash)).toBeNull();
    }
  });
});

describe("commentWriteProblem", () => {
  it("classifies by status", () => {
    expect(commentWriteProblem(new StoryDataConflictError())).toBe(
      "paragraph_changed",
    );
    expect(commentWriteProblem(new StoryDataError(429, "x"))).toBe(
      "rate_limited",
    );
    expect(commentWriteProblem(new StoryDataError(403, "x"))).toBe(
      "forbidden",
    );
    expect(commentWriteProblem(new StoryDataError(404, "x"))).toBe("gone");
    expect(commentWriteProblem(new Error("offline"))).toBe("failed");
  });
});
