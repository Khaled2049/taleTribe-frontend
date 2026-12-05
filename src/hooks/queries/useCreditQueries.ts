import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "./queryKeys";
import { creditService } from "@/cloudFunctions/credits";

export function useAiCreditsQuery(userId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.user.aiCredits(userId!),
    queryFn: () => creditService.getBalance(),
    enabled: !!userId,
    // Balance updates on demand only, through a manual refetch.
    // staleTime: Infinity + refetchOnMount: false
    // mean it fetches once to seed, then never background-refetches on
    // remount/focus/reconnect, so opening the editor doesn't hit the endpoint.
    staleTime: Infinity,
    refetchOnMount: false,
    // Override the global retry: 1 — a transient hiccup in the
    // Function -> agents -> creditProxy chain would otherwise silently fire a
    // second invocation. The manual refresh button already covers retrying.
    retry: 0,
  });
}
