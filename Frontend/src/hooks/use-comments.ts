import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import type { LessonComment } from "@/types/content";

export function useComments(lessonId: string) {
  return useQuery({
    queryKey: ["comments", lessonId],
    queryFn: () => api.get<LessonComment[]>(`/api/lessons/${lessonId}/comments`),
  });
}

export function useAddComment(lessonId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { content: string; parent_id: string | null }) =>
      api.post<LessonComment>(`/api/lessons/${lessonId}/comments`, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["comments", lessonId] }),
  });
}

export function useDeleteComment(lessonId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/api/comments/${id}`),
    // Also after a failure: someone else may have deleted it already.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["comments", lessonId] }),
  });
}
