import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { Roadmap } from "@/types/coach";

const KEY = ["roadmap"];

/** null when the learner has not chosen a roadmap yet. */
export function useRoadmap() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => api.get<Roadmap | null>("/api/me/roadmap"),
  });
}

export function useSaveRoadmap() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { goal: string; lesson_ids: string[] }) =>
      api.put<Roadmap>("/api/me/roadmap", body),
    onSuccess: (roadmap) => {
      queryClient.setQueryData(KEY, roadmap);
      queryClient.invalidateQueries({ queryKey: ["recommendations"] });
    },
  });
}

export function useDeleteRoadmap() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete("/api/me/roadmap"),
    onSuccess: () => {
      queryClient.setQueryData(KEY, null);
      queryClient.invalidateQueries({ queryKey: ["recommendations"] });
    },
  });
}
