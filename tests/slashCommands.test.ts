import { describe, expect, it } from "vitest";
import {
  HELP_COMMAND,
  parseModelCommand,
  parseSlashCommand,
} from "@/components/chat/slashCommands";

describe("parseSlashCommand", () => {
  it("recognizes the help command however it is typed", () => {
    expect(parseSlashCommand("/help")).toBe("help");
    expect(parseSlashCommand("  /HELP  ")).toBe("help");
    expect(parseSlashCommand("/?")).toBe("help");
    expect(parseSlashCommand(HELP_COMMAND)).toBe("help");
  });

  it("leaves anything that is not exactly a command to the assistant", () => {
    for (const text of [
      "",
      "   ",
      "help",
      "/helo",
      "/helpme",
      "//help",
      "/help me tighten this paragraph",
      "please /help",
      "/ help",
    ]) {
      expect(parseSlashCommand(text), text).toBeNull();
    }
  });
});

describe("parseModelCommand", () => {
  it("reads the bare command and its argument", () => {
    expect(parseModelCommand("/model")).toBe("");
    expect(parseModelCommand("  /MODEL claude sonnet ")).toBe("claude sonnet");
  });

  it("leaves prose that merely starts like the command alone", () => {
    for (const text of [
      "/models",
      "/modeling clay",
      "model sonnet",
      "use /model",
    ]) {
      expect(parseModelCommand(text), text).toBeNull();
    }
  });
});
