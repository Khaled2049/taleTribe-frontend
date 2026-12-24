import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useBookClubCache } from "@/hooks/queries/useBookClubQueries";
import { buildChapters } from "@/lib/clubSchedule";
import { IClub, IReadingSchedule } from "@/types/IClub";
import { bookClubRepo } from "../bookClubRepo";

type PacingType = IReadingSchedule["pacing"]["type"];

const PACING_LABELS: Record<PacingType, string> = {
  "chapters-per-week": "Chapters per week",
  "chapters-per-days": "Days per chapter",
  custom: "Weeks per chapter",
};

const ScheduleDialog = ({
  club,
  onClose,
}: {
  club: IClub;
  onClose: () => void;
}) => {
  const updateClubCache = useBookClubCache(club.id);
  const schedule = club.readingSchedule;
  const [startDate, setStartDate] = useState(schedule?.startDate ?? "");
  const [type, setType] = useState<PacingType>(
    schedule?.pacing.type ?? "chapters-per-week",
  );
  const [value, setValue] = useState(schedule?.pacing.value ?? 2);
  const [totalChapters, setTotalChapters] = useState(
    schedule?.totalChapters || club.bookOfTheMonth?.totalChapters || 20,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!startDate) {
      setError("Choose a start date.");
      return;
    }
    setIsSaving(true);
    setError(null);
    const pacing = { type, value };
    try {
      await updateClubCache(
        await bookClubRepo.updateReadingSchedule(club.id, {
          startDate,
          pacing,
          chapters: buildChapters(startDate, pacing, totalChapters),
          totalChapters,
        }),
      );
      onClose();
    } catch (err) {
      console.error("Failed to save schedule:", err);
      setError("We couldn't save the schedule. Please try again.");
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="font-heading text-ns-ink">
            Reading pace
          </DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="pace-start">Start date</Label>
            <Input
              id="pace-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pace-total">Total chapters</Label>
            <Input
              id="pace-total"
              type="number"
              min="1"
              value={totalChapters}
              onChange={(e) =>
                setTotalChapters(Math.max(1, parseInt(e.target.value) || 1))
              }
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pace-type">Pace</Label>
            <Select
              value={type}
              onValueChange={(next) => setType(next as PacingType)}
            >
              <SelectTrigger id="pace-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(PACING_LABELS).map(([key, label]) => (
                  <SelectItem key={key} value={key}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pace-value">{PACING_LABELS[type]}</Label>
            <Input
              id="pace-value"
              type="number"
              min="1"
              value={value}
              onChange={(e) =>
                setValue(Math.max(1, parseInt(e.target.value) || 1))
              }
            />
          </div>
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
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ScheduleDialog;
