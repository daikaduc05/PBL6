import type { LessonLevel } from "@/types/content";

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
