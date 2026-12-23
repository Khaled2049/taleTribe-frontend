import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getAiProviderCatalog,
  getAiSettings,
} from "@/cloudFunctions/aiSettings";
import { modelChoices, type ModelChoices } from "./assistantModels";

/** The models this writer may pick; empty (picker hidden) until both load. */
export function useModelChoices(): ModelChoices {
  const catalog = useQuery({
    queryKey: ["ai-provider-catalog"],
    queryFn: getAiProviderCatalog,
    staleTime: 5 * 60_000,
  });
  // Short-lived so a key added or removed in Settings shows up on return.
  const settings = useQuery({
    queryKey: ["ai-settings-summary"],
    queryFn: getAiSettings,
    staleTime: 30_000,
  });
  return useMemo(
    () =>
      settings.isSuccess
        ? modelChoices(catalog.data, settings.data)
        : { models: [], defaultId: null, byok: false },
    [catalog.data, settings.data, settings.isSuccess],
  );
}
