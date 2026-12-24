import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useBookClubCache } from "@/hooks/queries/useBookClubQueries";
import { IClub } from "@/types/IClub";
import { bookClubRepo } from "../bookClubRepo";

const GENRES = [
  "Fantasy",
  "Mystery",
  "Romance",
  "Sci-Fi",
  "Literary Fiction",
  "Non-Fiction",
  "Thriller",
  "Historical",
  "Horror",
  "Biography",
];

const ClubSettingsDialog = ({
  club,
  onClose,
}: {
  club: IClub;
  onClose: () => void;
}) => {
  const updateClubCache = useBookClubCache(club.id);
  const [name, setName] = useState(club.name);
  const [description, setDescription] = useState(club.description);
  const [category, setCategory] = useState(club.category);
  const [meetUp, setMeetUp] = useState(club.meetUp ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await updateClubCache(
        await bookClubRepo.updateBookClub(club.id, {
          ...club,
          name: name.trim(),
          description: description.trim(),
          category: category.trim(),
          meetUp: meetUp.trim(),
        }),
      );
      onClose();
    } catch (err) {
      console.error("Failed to update club:", err);
      setError("We couldn't save the club. Please try again.");
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle className="font-heading text-ns-ink">
            Club details
          </DialogTitle>
        </DialogHeader>
        <form
          id="club-settings"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="settings-name">Name</Label>
            <Input
              id="settings-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={200}
              autoComplete="off"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="settings-about">About</Label>
            <Textarea
              id="settings-about"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={5000}
              rows={3}
              placeholder="Who is this club for?"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="settings-genre">Genre</Label>
            <Input
              id="settings-genre"
              list="club-genres"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              maxLength={100}
              autoComplete="off"
            />
            <datalist id="club-genres">
              {GENRES.map((genre) => (
                <option key={genre} value={genre} />
              ))}
            </datalist>
          </div>
          <div className="space-y-2">
            <Label htmlFor="settings-meetup">Next meetup</Label>
            <Textarea
              id="settings-meetup"
              value={meetUp}
              onChange={(e) => setMeetUp(e.target.value)}
              maxLength={200}
              rows={2}
              placeholder="Saturday, June 14 at 7pm, online"
            />
          </div>
          {error && (
            <p className="font-ui text-sm text-ns-destructive" role="alert">
              {error}
            </p>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="club-settings"
            disabled={isSaving || !name.trim()}
          >
            {isSaving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ClubSettingsDialog;
