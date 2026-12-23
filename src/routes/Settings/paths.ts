export type SettingsSection = "profile" | "ai" | "account";

/** A settings section's URL; `/settings` alone opens the first. */
export const settingsPath = (section: SettingsSection = "profile") =>
  `/settings/${section}`;
