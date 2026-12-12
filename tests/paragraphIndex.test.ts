// @vitest-environment happy-dom
// buildChapterModel parses with DOMParser, which Node lacks; only this file needs a DOM.
import { describe, expect, it } from "vitest";
import { buildChapterModel } from "../packages/reader-ui/src/routes/Story/hooks/useChapterModel";
import fixture from "./fixtures/paragraphs.json";

// KEEP IN SYNC: a copy of story-data's internal/store/testdata/paragraphs.json.
// Both sides must agree on which blocks are commentable paragraphs and their order.
describe("paragraph indexes match story-data", () => {
  for (const tc of fixture.cases) {
    it(tc.name, () => {
      const paragraphs = buildChapterModel(tc.html).blocks.filter(
        (b) => b.paragraphIndex !== undefined,
      );
      expect(paragraphs.map((b) => b.paragraphIndex)).toEqual(
        tc.paragraphs.map((_, i) => i),
      );
      // The reader keeps raw text; story-data's is whitespace-normalized.
      const words = (s: string) => s.replace(/\s+/g, "");
      expect(paragraphs.map((b) => words(b.text ?? ""))).toEqual(
        tc.paragraphs.map(words),
      );
    });
  }
});
