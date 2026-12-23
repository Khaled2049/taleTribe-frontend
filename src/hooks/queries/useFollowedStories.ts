import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { readingHistoryRepo } from "@novelsync/story-data-client";
import { toast } from "sonner";

export function useFollowedStories(uid: string) {
  const client = useQueryClient();
  const queryKey = ["followed-stories", uid];
  const list = useQuery({
    queryKey,
    queryFn: () => readingHistoryRepo.followedStories(),
    enabled: !!uid,
  });
  const toggle = useMutation({
    mutationFn: ({ id, follow }: { id: string; follow: boolean }) =>
      readingHistoryRepo.setStoryFollow(id, follow),
    onSuccess: () => client.invalidateQueries({ queryKey }),
    onError: () => {
      toast.error("Couldn’t update followed stories. Try again.");
    },
  });
  return { list, toggle };
}
