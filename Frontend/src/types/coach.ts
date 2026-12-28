import type { LessonAccess, LessonLevel } from "@/types/content";

export interface Recommendation {
  lesson_id: string;
  title: string;
  level: LessonLevel;
  category_name: string;
  reason: "roadmap" | "review" | "continue" | "level_up" | "favorite" | "retry" | "start";
  message: string;
}

export interface AssistantStatus {
  enabled: boolean;
  daily_limit: number;
  remaining: number;
}

export interface ProposedRoadmap {
  goal: string;
  lessons: { lesson_id: string; title: string; level: LessonLevel }[];
}

export interface Roadmap {
  goal: string;
  created_at: string;
  completed: number;
  /** null once every lesson is done */
  current_lesson_id: string | null;
  lessons: {
    lesson_id: string;
    title: string;
    level: LessonLevel;
    access: LessonAccess;
    category_name: string;
    score: number | null;
    done: boolean;
  }[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  /** Shown as a card the learner can accept. */
  roadmap?: ProposedRoadmap;
}

/** What POST /api/me/assistant/chat streams: any number of `delta` and `roadmap`,
 * then one `done` or `error`. */
export type ChatEvent =
  | { type: "delta"; text: string }
  | ({ type: "roadmap" } & ProposedRoadmap)
  | { type: "done"; remaining: number }
  | { type: "error"; message: string; remaining: number };
