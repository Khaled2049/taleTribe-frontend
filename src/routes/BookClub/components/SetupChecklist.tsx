import { ChevronRight } from "lucide-react";
import { hasBook } from "@/utils/bookMapping";
import { IClub } from "@/types/IClub";

export type SetupStep = "book" | "settings" | "pace" | "thread";

/** What a founder has left to set up. Renders nothing once all is done. */
const SetupChecklist = ({
  club,
  onStep,
}: {
  club: IClub;
  onStep: (step: SetupStep) => void;
}) => {
  const steps: { id: SetupStep; label: string; done: boolean }[] = [
    { id: "book", label: "Choose a book", done: hasBook(club.bookOfTheMonth) },
    {
      id: "settings",
      label: "Describe the club",
      done: !!club.description.trim(),
    },
    {
      id: "pace",
      label: "Set a reading pace",
      done: !!club.readingSchedule?.chapters.length,
    },
    {
      id: "thread",
      label: "Start the first discussion",
      done: !!club.discussionPrompts?.length,
    },
  ];
  const remaining = steps.filter((step) => !step.done);
  if (remaining.length === 0) return null;

  return (
    <section className="rounded-ns-lg border border-ns-border bg-ns-surface px-4 py-3">
      <h2 className="font-ui text-sm font-semibold text-ns-ink">
        Finish setting up
      </h2>
      <ul>
        {remaining.map((step) => (
          <li key={step.id}>
            <button
              type="button"
              onClick={() => onStep(step.id)}
              className="flex w-full items-center justify-between py-2 text-left font-ui text-sm text-ns-ink-secondary transition-colors hover:text-ns-accent"
            >
              {step.label}
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default SetupChecklist;
