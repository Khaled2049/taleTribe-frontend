import { describe, expect, it } from "vitest";
import {
  contextReading,
  contextTitle,
  windowOf,
} from "@/components/chat/contextMeter";
import { parseSessionCommand } from "@/components/chat/slashCommands";

describe("context meter", () => {
  it("reads the last prompt against the window", () => {
    expect(contextReading(25_000, 100_000)).toEqual({
      tokens: 25_000,
      window: 100_000,
      percent: 25,
      high: false,
    });
    expect(contextReading(10, 1_000_000)?.percent).toBe(1);
    const full = contextReading(90_000, 100_000)!;
    expect(full.high).toBe(true);
    expect(contextTitle(full)).toMatch(/\/compact/);
  });

  it("shows nothing when either side is unknown", () => {
    expect(contextReading(null, 100_000)).toBeNull();
    expect(contextReading(500, null)).toBeNull();
    expect(contextReading(500, 0)).toBeNull();
  });

  it("finds the selected model's window", () => {
    const models = [
      { id: "a/x", contextWindow: 8_000 },
      { id: "a/y", contextWindow: null },
    ] as unknown as Parameters<typeof windowOf>[0];
    expect(windowOf(models, "a/x")).toBe(8_000);
    expect(windowOf(models, "a/y")).toBeNull();
    expect(windowOf(models, null)).toBeNull();
  });
});

describe("session commands", () => {
  it("matches only the bare commands", () => {
    expect(parseSessionCommand(" /COMPACT ")).toBe("compact");
    expect(parseSessionCommand("/clear")).toBe("clear");
    expect(parseSessionCommand("/compact now")).toBeNull();
    expect(parseSessionCommand("/clearly")).toBeNull();
  });
});
