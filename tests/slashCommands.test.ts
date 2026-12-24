import { describe, expect, it } from "vitest";
import {
  parseModeCommand,
  parseModelCommand,
  parsePlanCommand,
  parseRememberCommand,
  parseSessionCommand,
  parseSlashCommand,
} from "@/components/chat/slashCommands";

describe("slashCommands", () => {
  it("parses exact bare commands and rejects prose", () => {
    expect(parseSlashCommand("  /HELP  ")).toBe("help");
    expect(parseSlashCommand("/?")).toBe("help");
    for (const text of ["", "help", "/helpme", "/help me tighten this paragraph", "please /help"]) {
      expect(parseSlashCommand(text), text).toBeNull();
    }

    expect(parseSessionCommand(" /COMPACT ")).toBe("compact");
    expect(parseSessionCommand("/clear")).toBe("clear");
    expect(parseSessionCommand("/compact now")).toBeNull();
    expect(parseSessionCommand("/clearly")).toBeNull();
  });

  it("parses commands with arguments only on a whole-word boundary", () => {
    expect(parseModelCommand("/model")).toBe("");
    expect(parseModelCommand("  /MODEL claude sonnet ")).toBe("claude sonnet");
    expect(parseModelCommand("/models")).toBeNull();

    expect(parseModeCommand(" /MODE ")).toBe("");
    expect(parseModeCommand("/mode read")).toBe("read");
    expect(parseModeCommand("/modes")).toBeNull();

    expect(parsePlanCommand(" /PLAN ")).toBe("");
    expect(parsePlanCommand("/plan  the storm ")).toBe("the storm");
    expect(parsePlanCommand("/planet")).toBeNull();

    expect(parseRememberCommand("/remember")).toBe("");
    expect(parseRememberCommand(" /REMEMBER rules: x ")).toBe("rules: x");
    expect(parseRememberCommand("/remembering the war")).toBeNull();
  });
});
