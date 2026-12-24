import { useState } from "react";
import { X } from "lucide-react";
import { BookPicker } from "@/components/common/BookPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RATE_LIMITS } from "@/config/rateLimits";
import { useBookClubCache } from "@/hooks/queries/useBookClubQueries";
import { withPoll } from "@/lib/bookClubDetail";
import { IBookOfTheMonth, IPollOption } from "@/types/IClub";
import { bookClubRepo } from "../bookClubRepo";

const PollDialog = ({
  clubId,
  onClose,
}: {
  clubId: string;
  onClose: () => void;
}) => {
  const updateClubCache = useBookClubCache(clubId);
  const [question, setQuestion] = useState("What should we read next?");
  const [options, setOptions] = useState<IPollOption[]>([]);
  const [endDate, setEndDate] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addBook = (book: IBookOfTheMonth) => {
    if (options.length >= RATE_LIMITS.MAX_POLL_OPTIONS) {
      setError(`A vote can have up to ${RATE_LIMITS.MAX_POLL_OPTIONS} books.`);
      return;
    }
    if (options.some((option) => option.bookData?.id === book.id)) {
      setError("That book is already on the list.");
      return;
    }
    setError(null);
    setOptions([
      ...options,
      {
        text: book.volumeInfo.title.slice(
          0,
          RATE_LIMITS.MAX_POLL_OPTION_LENGTH,
        ),
        bookData: book,
      },
    ]);
  };

  const handleCreate = async () => {
    setIsSaving(true);
    setError(null);
    try {
      const created = await bookClubRepo.createPoll(clubId, {
        type: "book-selection",
        question: question.trim(),
        options,
        ...(endDate ? { endDate } : {}),
      });
      await updateClubCache((cached) => withPoll(cached, created));
      onClose();
    } catch (err) {
      console.error("Failed to create poll:", err);
      setError(err instanceof Error ? err.message : "Failed to open the vote");
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="font-heading text-ns-ink">
            Vote on the next book
          </DialogTitle>
          <DialogDescription>
            Add at least two books for members to choose from.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="poll-question">Question</Label>
            <Input
              id="poll-question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={RATE_LIMITS.MAX_POLL_QUESTION_LENGTH}
            />
          </div>

          {options.length > 0 && (
            <ul className="divide-y divide-ns-border">
              {options.map((option, index) => (
                <li
                  key={option.bookData?.id ?? index}
                  className="flex items-center justify-between gap-3 py-2 font-ui text-sm text-ns-ink"
                >
                  <span className="truncate">{option.text}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setOptions(options.filter((_, i) => i !== index))
                    }
                    className="shrink-0 text-ns-ink-muted transition-colors hover:text-ns-accent"
                    aria-label={`Remove ${option.text}`}
                  >
                    <X size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="space-y-2">
            <Label>Add a book</Label>
            <BookPicker onSelect={addBook} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="poll-end">End date (optional)</Label>
            <Input
              id="poll-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>

          {error && (
            <p className="font-ui text-sm text-ns-destructive" role="alert">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            onClick={handleCreate}
            disabled={isSaving || !question.trim() || options.length < 2}
          >
            {isSaving ? "Opening…" : "Open the vote"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PollDialog;
