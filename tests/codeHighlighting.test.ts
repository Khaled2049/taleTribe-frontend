import { describe, expect, it } from "vitest";
import {
  codeGrammarsLoaded,
  loadCodeGrammars,
  lowlight,
} from "@/components/editor/codeHighlighting";

// Module state is shared, so these run in order: empty first, then loaded.
describe("loadCodeGrammars", () => {
  it("starts with no grammars registered", () => {
    expect(codeGrammarsLoaded()).toBe(false);
    expect(lowlight.listLanguages()).toEqual([]);
  });

  it("registers every language and alias once loaded", async () => {
    await loadCodeGrammars();
    expect(codeGrammarsLoaded()).toBe(true);
    for (const language of [
      "javascript",
      "js",
      "typescript",
      "ts",
      "python",
      "py",
      "css",
      "html",
      "xml",
      "bash",
      "sh",
      "json",
      "rust",
      "go",
    ]) {
      expect(lowlight.registered(language)).toBe(true);
    }
  });

  it("reuses the same load", () => {
    expect(loadCodeGrammars()).toBe(loadCodeGrammars());
  });
});
