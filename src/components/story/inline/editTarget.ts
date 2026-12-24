import type { InlineTarget } from "@novelsync/assistant-contracts";
import type { StorySnapshot } from "@/components/chat/storyChangeApply";
import type { DraftKind } from "./drafts";

const normalize = (s: string) =>
  s.trim().toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ");
type Entry = { id: string; name: string; revision?: number };
type Candidate = {
  entry: Entry;
  kind: InlineTarget["kind"];
  plotLineId?: string;
};

// Resolve explicit edits before spending credits. Never guess between two
// names or quietly turn a failed edit into a new record.
export function editTarget(
  kind: DraftKind,
  idea: string,
  story: StorySnapshot,
): InlineTarget | undefined {
  const text = normalize(idea);
  const command = text.match(
    /\b(edit|change|update|revise|rewrite|rename|modify|rework|transform|turn|make)\s+(.+)/,
  );
  if (
    !command ||
    /\b(create|invent|generate|add|draft)\b/.test(text.slice(0, command.index))
  )
    return;
  const subject = command[2].replace(
    /^(?:the )?(?:character|place|location|plot line|plot event|event)\s+/,
    "",
  );
  const quoted = subject.match(/^(?:["“]([^"”]+)["”]|'(.+?)'(?=\s|$))/);
  const wanted = quoted ? normalize(quoted[1] ?? quoted[2]) : subject;
  const entries: Candidate[] =
    kind === "plot"
      ? (story.plots ?? []).flatMap((line) => [
          { entry: line, kind: "plot" as const },
          ...line.events.map((entry) => ({
            entry,
            kind: "event" as const,
            plotLineId: line.id,
          })),
        ])
      : ((kind === "place" ? story.places : story.characters) ?? []).map(
          (entry) => ({ entry, kind }),
        );
  const matches = entries.filter(({ entry }) => {
    const name = normalize(entry.name);
    return (
      name &&
      (wanted === name ||
        (!quoted &&
          wanted.startsWith(name) &&
          /^[\s,.:;'!?]/.test(wanted.slice(name.length))))
    );
  });
  if (
    !matches.length &&
    !quoted &&
    ((["make", "turn"].includes(command[1]) && !/\binto\b/.test(subject)) ||
      (command.index &&
        /\b(where|who|that|when|whose|which)\b/.test(
          text.slice(0, command.index),
        )))
  )
    return;
  if (matches.length !== 1)
    throw new Error(
      matches.length
        ? "More than one entry matches. Use a unique name in quotes."
        : "No matching entry found. Put its exact name in quotes after “edit”.",
    );
  const { entry, kind: targetKind, plotLineId } = matches[0];
  if (entry.revision === undefined)
    throw new Error(
      "Reload this page to get the latest version before editing.",
    );
  return {
    kind: targetKind,
    entityId: entry.id,
    revision: entry.revision,
    plotLineId,
  };
}
