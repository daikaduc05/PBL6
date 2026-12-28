// Same shapes as Frontend/src/types/{api,content,quiz}.ts — the app talks to
// the same BFF route handlers (/api/*) as the web, so the payloads match.

export interface ApiErrorBody {
  error: { code: string; message: string; details: unknown; request_id: string };
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  expires_in: number;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: "CUSTOMER" | "EDITOR" | "ADMIN";
  status: "ACTIVE" | "INACTIVE" | "LOCKED";
  is_vip: boolean;
  vip_expired_at: string | null;
  created_at: string;
}

export type PlanCode = "VIP_1_MONTH";

/** Mirrors Backend/services/payment/src/payment/plans.py (no GET /plans). */
export const PLAN = { code: "VIP_1_MONTH" as PlanCode, name: "Gói VIP", amount: 5000, duration_days: 30 };

export interface CheckoutResponse {
  transaction_id: string;
  status: "PENDING" | "SUCCESS" | "FAILED";
  qr_code_url: string;
  transfer_content: string;
  amount: string;
  bank_account_number: string;
  bank_code: string;
}

export type NotificationType =
  | "STUDY_REMINDER"
  | "PAYMENT_SUCCEEDED"
  | "VIP_EXPIRED"
  | "ACCOUNT_LOCKED"
  | "ACCOUNT_UNLOCKED"
  | "LESSON_PUBLISHED";

export interface NotificationItem {
  id: string;
  title: string;
  content: string;
  type: NotificationType;
  is_read: boolean;
  created_at: string;
}

export interface NotificationPage {
  items: NotificationItem[];
  total: number;
  page: number;
  size: number;
  unread_count: number;
}

export interface NotificationSettings {
  enable_daily_reminder: boolean;
  reminder_hour: number;
  reminder_minute: number;
  device_token: string | null;
}

export type LessonLevel = "easy" | "medium" | "hard";
export type LessonAccess = "public" | "vip";

export interface Category {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
  sort_order: number;
}

export interface CategoryTree extends Category {
  children: CategoryTree[];
}

export interface Lesson {
  id: string;
  category_id: string;
  title: string;
  body: string | null;
  level: LessonLevel;
  access: LessonAccess;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface LessonPage {
  items: Lesson[];
  total: number;
  page: number;
  size: number;
}

export interface MediaAsset {
  id: string;
  lesson_id: string;
  kind: "image" | "audio" | "video";
  cdn_url: string;
  bytes: number;
}

export interface HistoryItem {
  id: string;
  lesson_id: string;
  highest_score: number;
  completed_at: string;
  lesson_title?: string;
  level?: LessonLevel;
}

export interface FavoritesResponse {
  items: (Lesson & { favorited_at?: string })[];
  total: number;
}

export interface QuizQuestion {
  id: string;
  content: string;
  type: "SINGLE_CHOICE" | "MULTI_CHOICE";
  options: { id: string; content: string }[];
}

export interface Quiz {
  id: string;
  lesson_id: string;
  title: string;
  questions: QuizQuestion[];
}

export interface AnswerSubmit {
  question_id: string;
  selected_option_ids: string[];
}

export interface QuizResult {
  quiz_id: string;
  lesson_id: string;
  score: number;
  highest_score: number;
  total_questions: number;
  correct_answers_count: number;
  passed: boolean;
  completed_at: string;
  results: {
    question_id: string;
    is_correct: boolean;
    selected_option_ids: string[];
    correct_option_ids: string[];
  }[];
}

export interface LessonComment {
  id: string;
  lesson_id: string;
  user_id: string;
  /** Null when the account is gone or its name could not be read. */
  author_name: string | null;
  parent_id: string | null;
  content: string;
  created_at: string;
  replies: LessonComment[];
}

// ---- Leo, the study coach (Frontend/src/types/coach.ts) -----------------------
export interface Recommendation {
  lesson_id: string;
  title: string;
  level: LessonLevel;
  category_name: string;
  reason: "review" | "continue" | "level_up" | "favorite" | "retry" | "start";
  message: string;
}

export interface AssistantStatus {
  enabled: boolean;
  daily_limit: number;
  remaining: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/** What POST /api/me/assistant/chat streams: any number of `delta`, then
 * one `done` or `error`. */
export type ChatEvent =
  | { type: "delta"; text: string }
  | { type: "done"; remaining: number }
  | { type: "error"; message: string; remaining: number };
