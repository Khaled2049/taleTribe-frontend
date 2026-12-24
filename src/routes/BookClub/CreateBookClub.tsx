import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { IBookOfTheMonth, IClub } from "@/types/IClub";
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
import { useBookClubListCache } from "@/hooks/queries/useBookClubQueries";
import { queryKeys } from "@/hooks/queries/queryKeys";
import { toClubSummary, withClubFirst } from "@/lib/bookClubList";
import { bookClubRepo } from "./bookClubRepo";

const CreateBookClub = ({ onClose }: { onClose: () => void }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const patchClubs = useBookClubListCache();
  const [name, setName] = useState("");
  const [book, setBook] = useState<IBookOfTheMonth | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    setIsSaving(true);
    setError(null);
    let club: IClub;
    try {
      club = await bookClubRepo.createBookClub(name.trim());
    } catch (err) {
      console.error("Failed to create club:", err);
      setError("We couldn't create the club. Please try again.");
      setIsSaving(false);
      return;
    }
    // The club exists from here on, so a failed book must not invite a retry
    // that would create a second one.
    if (book) {
      try {
        club = await bookClubRepo.updateBookOfTheMonth(club.id, book);
      } catch (err) {
        console.error("Failed to save the first book:", err);
        toast.error(
          "Your club is ready, but its book didn't save. Choose it again here.",
        );
      }
    }
    const summary = toClubSummary(club);
    await patchClubs(club.id, (clubs) => withClubFirst(clubs, summary), true);
    queryClient.setQueryData(queryKeys.bookClubs.detail(club.id), club);
    navigate(`/book-clubs/${club.id}`);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="font-heading text-ns-ink">
            Start a book club
          </DialogTitle>
          <DialogDescription>
            Name it and pick a first book. You can add the rest later.
          </DialogDescription>
        </DialogHeader>

        <form
          id="create-club"
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreate();
          }}
          className="space-y-2"
        >
          <Label htmlFor="club-name">Club name</Label>
          <Input
            id="club-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={200}
            placeholder="The Midnight Readers"
            autoComplete="off"
            autoFocus
          />
        </form>

        <div className="space-y-2">
          <Label>First book (optional)</Label>
          <BookPicker onSelect={setBook} selected={book} />
        </div>

        {error && (
          <p className="font-ui text-sm text-ns-destructive" role="alert">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-club"
            disabled={isSaving || !name.trim()}
          >
            {isSaving ? "Creating…" : "Create club"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default CreateBookClub;
