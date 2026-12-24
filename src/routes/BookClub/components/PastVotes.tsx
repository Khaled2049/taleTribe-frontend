import { tallyVotes } from "@/lib/bookClubDetail";
import { IPoll } from "@/types/IClub";

const PastVotes = ({ polls }: { polls: IPoll[] }) => {
  const past = polls.filter((poll) => !poll.isActive);
  if (past.length === 0) return null;

  return (
    <details className="font-ui text-sm">
      <summary className="cursor-pointer text-ns-ink-secondary hover:text-ns-ink">
        Past votes ({past.length})
      </summary>
      <ul className="mt-4 space-y-4">
        {past.map((poll) => {
          const { counts, leaders } = tallyVotes(poll);
          return (
            <li key={poll.id}>
              <p className="mb-1 text-ns-ink">{poll.question}</p>
              {poll.options.map((option, index) => (
                <p
                  key={index}
                  className={`flex justify-between gap-4 ${
                    leaders.includes(index)
                      ? "font-semibold text-ns-ink"
                      : "text-ns-ink-muted"
                  }`}
                >
                  <span className="min-w-0 truncate">{option.text}</span>
                  <span className="tabular-nums">{counts[index]}</span>
                </p>
              ))}
            </li>
          );
        })}
      </ul>
    </details>
  );
};

export default PastVotes;
