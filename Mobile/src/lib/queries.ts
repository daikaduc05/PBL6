// Data hooks — same endpoints and query keys as Frontend/src/hooks/*.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, refreshSession } from "@/lib/api";
import { isPaid, type PendingPayment } from "@/lib/pending-payment";
import type {
  AnswerSubmit,
  CategoryTree,
  CheckoutResponse,
  FavoritesResponse,
  HistoryItem,
  AssistantStatus,
  LessonComment,
  Recommendation,
  Lesson,
  LessonLevel,
  LessonPage,
  MediaAsset,
  NotificationPage,
  NotificationSettings,
  PlanCode,
  Quiz,
  QuizResult,
  UserProfile,
} from "@/types/api";

// ---- account ------------------------------------------------------------------
export function useProfile() {
  return useQuery({ queryKey: ["profile"], queryFn: () => api.get<UserProfile>("/api/users/me") });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (full_name: string) => api.patch<UserProfile>("/api/users/me", { full_name }),
    onSuccess: (p) => qc.setQueryData(["profile"], p),
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (body: { current_password: string; new_password: string }) =>
      api.post<void>("/api/users/me/change-password", body),
  });
}

// ---- content ------------------------------------------------------------------
export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get<CategoryTree[]>("/api/categories"),
    staleTime: 5 * 60 * 1000,
  });
}

export interface LessonFilter {
  category_id?: string;
  level?: LessonLevel | "all";
  q?: string;
}

const PAGE_SIZE = 20;

export function useLessons(filter: LessonFilter) {
  return useInfiniteQuery({
    queryKey: ["lessons", filter],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams({ page: String(pageParam), size: String(PAGE_SIZE) });
      if (filter.category_id) p.set("category_id", filter.category_id);
      if (filter.level && filter.level !== "all") p.set("level", filter.level);
      if (filter.q) p.set("q", filter.q);
      return api.get<LessonPage>(`/api/lessons?${p}`);
    },
    // Content Service currently reports `total` as the size of the returned
    // page, so a full page is the only reliable "there may be more" signal.
    getNextPageParam: (last) => (last.items.length >= PAGE_SIZE ? last.page + 1 : undefined),
    // It also lists DRAFT/PENDING/REJECTED lessons to everyone; students
    // should only ever see published ones. Older servers sort by created_at
    // alone, so a lesson can come back on two pages: keep its first copy.
    select: (data) => {
      const seen = new Set<string>();
      return {
        ...data,
        pages: data.pages.map((pg) => ({
          ...pg,
          items: pg.items.filter((l) => {
            if (l.status !== "published" || seen.has(l.id)) return false;
            seen.add(l.id);
            return true;
          }),
        })),
      };
    },
    staleTime: 60 * 1000,
  });
}

export function useLesson(id: string) {
  return useQuery({
    queryKey: ["lesson", id],
    queryFn: () => api.get<Lesson>(`/api/lessons/${id}`),
    enabled: Boolean(id),
  });
}

export function useLessonMedia(id: string) {
  return useQuery({
    queryKey: ["lesson-media", id],
    queryFn: () => api.get<MediaAsset[]>(`/api/media/lessons/${id}`),
    enabled: Boolean(id),
    staleTime: 5 * 60 * 1000,
  });
}

// ---- learning -----------------------------------------------------------------
export function useHistory() {
  return useQuery({
    queryKey: ["history"],
    queryFn: () => api.get<HistoryItem[]>("/api/learning/me/attempts"),
  });
}

export function useFavorites() {
  return useQuery({
    queryKey: ["favorites"],
    queryFn: () => api.get<FavoritesResponse>("/api/learning/favorites"),
  });
}

export function useFavoriteStatus(lessonId: string) {
  return useQuery({
    queryKey: ["favorite-status", lessonId],
    queryFn: () =>
      api.get<{ lesson_id: string; is_favorite: boolean }>(`/api/learning/favorites/${lessonId}`),
  });
}

export function useToggleFavorite(lessonId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (isFavorite: boolean) => {
      if (isFavorite) await api.del(`/api/learning/favorites/${lessonId}`);
      else await api.post(`/api/learning/favorites/${lessonId}`);
      return !isFavorite;
    },
    onSuccess: (now) => {
      qc.setQueryData(["favorite-status", lessonId], { lesson_id: lessonId, is_favorite: now });
      qc.invalidateQueries({ queryKey: ["favorites"] });
    },
  });
}

/** Same lookup as the web quiz page: by lesson id first, then as a quiz id. */
export function useLessonQuiz(lessonId: string) {
  return useQuery({
    queryKey: ["quiz-by-lesson", lessonId],
    queryFn: async () => {
      try {
        return await api.get<Quiz>(`/api/quizzes/lesson/${lessonId}`);
      } catch {
        return await api.get<Quiz>(`/api/quizzes/${lessonId}`);
      }
    },
    enabled: Boolean(lessonId),
  });
}

export function useSubmitQuiz() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { quizId: string; answers: AnswerSubmit[]; duration_seconds: number }) =>
      api.post<QuizResult>(`/api/quizzes/${v.quizId}/submit`, {
        answers: v.answers,
        duration_seconds: v.duration_seconds,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["history"] }),
  });
}

// ---- payment ------------------------------------------------------------------
export function useCheckout() {
  return useMutation({
    mutationFn: (plan_code: PlanCode) => api.post<CheckoutResponse>("/api/payments/checkout", { plan_code }),
  });
}

/** Polls /users/me while waiting for the SePay webhook to grant VIP
 * (webhook -> outbox -> RabbitMQ -> account). Paid means vip_expired_at moved,
 * so a renewal by a user who is already VIP counts too. Once paid, refreshes
 * the token pair so the JWT's `tier` claim becomes "vip" and VIP lessons unlock. */
export function useVipWatch(pending: PendingPayment | null) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ["profile", "vip-watch", pending?.tx.transaction_id],
    queryFn: async () => {
      const p = await api.get<UserProfile>("/api/users/me");
      if (pending && isPaid(p, pending)) {
        await refreshSession();
        qc.setQueryData(["profile"], p);
        qc.invalidateQueries({ queryKey: ["lesson"] });
      }
      return p;
    },
    enabled: Boolean(pending && !pending.paid),
    refetchInterval: (q) => (pending && isPaid(q.state.data, pending) ? false : 3000),
  });
}

// ---- notifications ------------------------------------------------------------
const NOTI_KEY = ["notifications"] as const;

export function useNotifications(unreadOnly: boolean) {
  return useInfiniteQuery({
    queryKey: [...NOTI_KEY, { unreadOnly }],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      api.get<NotificationPage>(
        `/api/notifications?${new URLSearchParams({
          page: String(pageParam),
          size: "20",
          unread_only: String(unreadOnly),
        })}`,
      ),
    getNextPageParam: (last) => (last.page * last.size < last.total ? last.page + 1 : undefined),
  });
}

export function useUnreadCount(enabled: boolean) {
  return useQuery({
    queryKey: [...NOTI_KEY, "unread"],
    queryFn: () => api.get<NotificationPage>("/api/notifications?page=1&size=1&unread_only=false"),
    select: (d) => d.unread_count,
    enabled,
    refetchInterval: 60 * 1000,
  });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.patch<void>(`/api/notifications/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: NOTI_KEY }),
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ updated: number }>("/api/notifications/read-all"),
    onSuccess: () => qc.invalidateQueries({ queryKey: NOTI_KEY }),
  });
}

export function useDeleteNotification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<void>(`/api/notifications/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: NOTI_KEY }),
  });
}

export function useNotificationSettings() {
  return useQuery({
    queryKey: ["notification-settings"],
    queryFn: () => api.get<NotificationSettings>("/api/notifications/settings"),
  });
}

export function useUpdateNotificationSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { enable_daily_reminder: boolean; reminder_hour: number; reminder_minute: number }) =>
      api.put<NotificationSettings>("/api/notifications/settings", body),
    onSuccess: (s) => qc.setQueryData(["notification-settings"], s),
  });
}

// ---- comments -------------------------------------------------------------------
export function useComments(lessonId: string, enabled = true) {
  return useQuery({
    queryKey: ["comments", lessonId],
    queryFn: () => api.get<LessonComment[]>(`/api/lessons/${lessonId}/comments`),
    enabled,
  });
}

export function useAddComment(lessonId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { content: string; parent_id: string | null }) =>
      api.post<LessonComment>(`/api/lessons/${lessonId}/comments`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["comments", lessonId] }),
  });
}

export function useDeleteComment(lessonId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<void>(`/api/comments/${id}`),
    // Also after a failure: someone else may have deleted it already.
    onSettled: () => qc.invalidateQueries({ queryKey: ["comments", lessonId] }),
  });
}

// ---- Leo, the study coach --------------------------------------------------------
export function useRecommendations(enabled = true) {
  return useQuery({
    queryKey: ["recommendations"],
    queryFn: () => api.get<Recommendation[]>("/api/me/recommendations"),
    enabled,
  });
}

export const ASSISTANT_STATUS_KEY = ["assistant-status"];

export function useAssistantStatus(enabled: boolean) {
  return useQuery({
    queryKey: ASSISTANT_STATUS_KEY,
    queryFn: () => api.get<AssistantStatus>("/api/me/assistant"),
    enabled,
  });
}
