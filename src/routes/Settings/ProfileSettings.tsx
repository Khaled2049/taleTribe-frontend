import React, { useRef, useState } from "react";
import { Loader2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EditableField } from "@/components/ui/editable-field";
import { useAuthContext } from "@/contexts/AuthContext";
import { storageService } from "@/services/StorageService";
import { validateImageFile } from "@/utils/imageUpload";
import { SettingsPanel } from "./SettingsPanel";

const ProfileSettings = () => {
  const { user, updateProfile } = useAuthContext();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // RequireAuth lets the page render before the profile has loaded.
  if (!user) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-ns-ink-muted" />
      </div>
    );
  }

  const handlePhotoSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    // Reset so re-selecting the same file still fires onChange.
    e.target.value = "";
    if (!file) return;

    const validationError = validateImageFile(file);
    if (validationError) {
      setPhotoError(validationError);
      return;
    }

    setPhotoError(null);
    setPhotoUploading(true);
    try {
      const photoURL = await storageService.uploadProfileImage(file, user.uid);
      // updateProfile persists public fields through story-data and refreshes
      // the public-profile query so the avatar updates everywhere.
      await updateProfile({ photoURL });
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : "Couldn't upload photo.",
      );
    } finally {
      setPhotoUploading(false);
    }
  };

  return (
    <>
      <SettingsPanel
        title="Photo"
        description="JPG, PNG or WebP. Shown on your profile, stories and comments."
      >
        <div className="flex items-center gap-5">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-ns-border bg-ns-surface">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="h-8 w-8 text-ns-ink-muted" />
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handlePhotoSelected}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={photoUploading}
            className="gap-2"
          >
            {photoUploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {photoUploading
              ? "Uploading…"
              : user.photoURL
                ? "Change photo"
                : "Upload photo"}
          </Button>
        </div>
        {photoError && (
          <p role="alert" className="mt-3 font-ui text-xs text-ns-destructive">
            {photoError}
          </p>
        )}
      </SettingsPanel>

      <SettingsPanel
        title="About you"
        description="Everything here is public. Click a field to edit it."
      >
        <div className="grid gap-x-6 gap-y-6 sm:grid-cols-2">
          <EditableField
            className="sm:col-span-2"
            label="Username"
            prefix="@"
            value={user.username || ""}
            onSave={(v) => updateProfile({ username: v })}
            placeholder="username"
            maxLength={20}
          />
          <EditableField
            label="First name"
            value={user.firstName || ""}
            onSave={(v) => updateProfile({ firstName: v })}
            placeholder="First name"
            maxLength={50}
          />
          <EditableField
            label="Last name"
            value={user.lastName || ""}
            onSave={(v) => updateProfile({ lastName: v })}
            placeholder="Last name"
            maxLength={50}
          />
          <EditableField
            className="sm:col-span-2"
            label="Bio"
            value={user.bio || ""}
            onSave={(v) => updateProfile({ bio: v })}
            placeholder="A line or two about you"
            multiline
            maxLength={300}
          />
          <EditableField
            label="Occupation"
            value={user.occupation || ""}
            onSave={(v) => updateProfile({ occupation: v })}
            placeholder="Occupation"
            maxLength={50}
          />
          <EditableField
            label="Location"
            value={user.location || ""}
            onSave={(v) => updateProfile({ location: v })}
            placeholder="Location"
            maxLength={50}
          />
          <EditableField
            className="sm:col-span-2"
            label="Writes about"
            value={user.writingInterests || ""}
            onSave={(v) => updateProfile({ writingInterests: v })}
            placeholder="Genres, themes, worlds"
            multiline
            maxLength={200}
          />
        </div>
      </SettingsPanel>
    </>
  );
};

export default ProfileSettings;
