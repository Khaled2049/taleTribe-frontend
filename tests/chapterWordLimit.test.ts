import { describe, expect, it } from "vitest";
import { chapterWordCount } from "../src/utils/chapterWordLimit";

function goWordCount(s: string): number {
  let n = 0;
  let inWord = false;
  for (const r of s) {
    if (r === " " || r === "\n" || r === "\t" || r === "\r") {
      inWord = false;
    } else if (!inWord) {
      n++;
      inWord = true;
    }
  }
  return n;
}

describe("chapterWordCount", () => {
  it("matches the Go implementation across representative documents", () => {
    const samples = [
      "",
      "   ",
      "<p></p>",
      "<p>Hello world</p>",
      "<p>one</p><p>two</p><p>three</p>",
      '<h1 class="text-3xl font-bold mb-4">A Title</h1><p>Body text here.</p>',
      '<p style="text-align: center; line-height: 1.8">Centred.</p>',
      "<p>Trailing space </p>\n<p>\tTabbed</p>\r\n",
      "a\u00a0b\u00a0c",
      "<ul><li>first</li><li>second</li></ul>",
    ];
    for (const sample of samples) {
      expect(chapterWordCount(sample), sample).toBe(goWordCount(sample));
    }
  });
});
