import React from "react";
import { Loader2 } from "lucide-react";
import {
  GUESTBOOK_POLICIES,
  GUESTBOOK_POLICY_LABELS,
} from "@/lib/guestbookPolicy";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useGuestbookAccess } from "./useGuestbookAccess";

interface GuestbookAccessCardProps {
  userId: string;
  current: unknown;
  isLoading?: boolean;
}

/** An inline control for the owner's current guestbook posting policy. */
const GuestbookAccessCard: React.FC<GuestbookAccessCardProps> = ({
  userId,
  current,
  isLoading = false,
}) => {
  const { policy, saving, error, choose } = useGuestbookAccess(userId, current);
  const { label, description } = GUESTBOOK_POLICY_LABELS[policy];

  return (
    <section
      aria-labelledby="guestbook-access-heading"
      aria-busy={isLoading || saving}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2
          id="guestbook-access-heading"
          className="font-heading text-xl text-ns-ink"
        >
          Who can leave a note
        </h2>
        {saving && (
          <span className="inline-flex items-center gap-1.5 font-ui text-xs text-ns-ink-muted">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            Saving
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="mt-3 animate-pulse" role="status">
          <span className="sr-only">Loading guestbook access</span>
          <div className="h-10 w-full rounded-ns bg-ns-surface" />
          <div className="mt-2 h-3 w-4/5 rounded bg-ns-surface" />
        </div>
      ) : (
        <>
          <Select value={policy} onValueChange={choose} disabled={saving}>
            <SelectTrigger
              aria-label="Who can leave a note"
              className="mt-3 h-10 border-ns-border bg-transparent font-ui text-[13.5px] font-medium"
            >
              <SelectValue>{label}</SelectValue>
            </SelectTrigger>
            <SelectContent position="popper">
              {GUESTBOOK_POLICIES.map((option) => (
                <SelectItem key={option} value={option}>
                  {GUESTBOOK_POLICY_LABELS[option].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="mt-2 font-ui text-[12.5px] leading-relaxed text-ns-ink-muted">
            {description}
          </p>
        </>
      )}

      <div aria-live="polite">
        {error && (
          <p className="mt-2 font-ui text-xs text-ns-destructive">{error}</p>
        )}
      </div>
    </section>
  );
};

export default GuestbookAccessCard;
