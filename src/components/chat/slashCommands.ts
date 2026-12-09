/**
 * The chat's local command vocabulary. Today there is exactly one command.
 *
 * Matching is exact on purpose. Prose legitimately begins with a slash, and a
 * composer that quietly swallows anything starting with `/` is worse than one
 * that sends a mistyped `/helo` to the model for the price of one cheap call.
 * So `/helo`, `/help me rewrite this` and `please /help` are all ordinary
 * prompts; only a message that is nothing but the command is intercepted.
 */
export type SlashCommand = "help";

const COMMANDS: Readonly<Record<string, SlashCommand>> = {
  "/help": "help",
  "/?": "help",
};

/** The command a message *is*, or null if it is a prompt for the assistant. */
export function parseSlashCommand(text: string): SlashCommand | null {
  return COMMANDS[text.trim().toLowerCase()] ?? null;
}

/** The canonical spelling, for suggestion chips and composer hints. */
export const HELP_COMMAND = "/help";

export const ROOM_COMMAND = "/room";

/**
 * The question after `/room`, `""` for the bare command, or null when the
 * message is not a room request.
 *
 * Unlike `/help` this command takes an argument, so it matches a prefix -- but
 * only as a whole word. `/roommate drama` is prose and stays a prompt.
 */
export function parseRoomCommand(text: string): string | null {
  const match = /^\/room(?:\s+([\s\S]*))?$/i.exec(text.trim());
  return match ? (match[1] ?? "").trim() : null;
}

export const MODEL_COMMAND = "/model";

/** The name after `/model`, `""` for the bare command, or null otherwise. */
export function parseModelCommand(text: string): string | null {
  const match = /^\/model(?:\s+([\s\S]*))?$/i.exec(text.trim());
  return match ? (match[1] ?? "").trim() : null;
}

export const PLAN_COMMAND = "/plan";

/** The request after `/plan`, `""` for the bare command, or null otherwise. */
export function parsePlanCommand(text: string): string | null {
  const match = /^\/plan(?:\s+([\s\S]*))?$/i.exec(text.trim());
  return match ? (match[1] ?? "").trim() : null;
}

export const MODE_COMMAND = "/mode";

/** The mode after `/mode`, `""` for the bare command, or null otherwise. */
export function parseModeCommand(text: string): string | null {
  const match = /^\/mode(?:\s+([\s\S]*))?$/i.exec(text.trim());
  return match ? (match[1] ?? "").trim() : null;
}

export const COMPACT_COMMAND = "/compact";
export const CLEAR_COMMAND = "/clear";

/** Whether the text is exactly `/compact` or `/clear`, case aside. */
export function parseSessionCommand(text: string): "compact" | "clear" | null {
  const match = /^\/(compact|clear)$/i.exec(text.trim());
  return match ? (match[1].toLowerCase() as "compact" | "clear") : null;
}

export const REMEMBER_COMMAND = "/remember";

/** The note after `/remember`, `""` for the bare command, or null otherwise. */
export function parseRememberCommand(text: string): string | null {
  const match = /^\/remember(?:\s+([\s\S]*))?$/i.exec(text.trim());
  return match ? (match[1] ?? "").trim() : null;
}

/** The local commands, for `/help`. */
export const SLASH_COMMANDS: readonly { usage: string; summary: string }[] = [
  { usage: HELP_COMMAND, summary: "Show what the assistant can do." },
  {
    usage: `${ROOM_COMMAND} <question>`,
    summary: "Hear from several specialists at once.",
  },
  {
    usage: `${PLAN_COMMAND} [request]`,
    summary:
      "Turn plan mode on or off, or plan one scene before it is written.",
  },
  {
    usage: `${MODE_COMMAND} [ask|auto|read]`,
    summary: "Choose whether I ask before changing your story.",
  },
  {
    usage: COMPACT_COMMAND,
    summary: "Fold this conversation so far into a summary, to free up room.",
  },
  {
    usage: CLEAR_COMMAND,
    summary: "Start a fresh conversation. Story memory carries over.",
  },
  {
    usage: `${REMEMBER_COMMAND} [section:] <note>`,
    summary: "Add a fact or rule to this story's memory.",
  },
  {
    usage: `${MODEL_COMMAND} [name]`,
    summary: "Choose the model for this conversation.",
  },
];
