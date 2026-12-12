import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { guestbookRepo } from "@novelsync/story-data-client";
import { toast } from "sonner";

export function useGuestbookSettings(ownerId?: string) {
  return useQuery({
    queryKey: ["guestbook-settings", ownerId],
    queryFn: () => guestbookRepo.settings(ownerId!),
    enabled: !!ownerId,
    staleTime: 30000,
  });
}

export function useGuestbookPin(ownerId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, pin }: { id: string; pin: boolean }) =>
      guestbookRepo.setPin(ownerId, id, pin),
    onSuccess: async (_, { pin }) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["guestbook-settings", ownerId] }),
        client.invalidateQueries({ queryKey: ["guestbook", ownerId] }),
      ]);
      toast.success(pin ? "Pinned to your guestbook" : "Entry unpinned");
    },
    onError: () => {
      toast.error("Couldn’t update your pinned entry. Try again.");
    },
  });
}
