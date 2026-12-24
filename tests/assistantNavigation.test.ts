import { describe, expect, it } from "vitest";
import { safeWebReferenceUrl } from "@/components/chat/assistantNavigation";

describe("safeWebReferenceUrl", () => {
  it("allows only explicit secure web reference URLs", () => {
    expect(safeWebReferenceUrl("story", "https://example.com")).toBeNull();
    expect(safeWebReferenceUrl("web", "javascript:alert(1)")).toBeNull();
    expect(safeWebReferenceUrl("web", "https://example.com/source")).toBe(
      "https://example.com/source",
    );
  });
});
