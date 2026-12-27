import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ClientApiError } from "@/lib/api-client";
import { readChatEvents } from "@/lib/chat-stream";
import type { AssistantStatus, ChatMessage, Recommendation } from "@/types/coach";

export function useRecommendations() {
  return useQuery({
    queryKey: ["recommendations"],
    queryFn: () => api.get<Recommendation[]>("/api/me/recommendations"),
  });
}

const STATUS_KEY = ["assistant-status"];

export function useAssistantStatus(enabled: boolean) {
  return useQuery({
    queryKey: STATUS_KEY,
    queryFn: () => api.get<AssistantStatus>("/api/me/assistant"),
    enabled,
  });
}

/** The backend accepts at most this many messages; older ones are dropped
 * from the request but stay on screen. */
const MAX_TURNS = 12;
const INTERRUPTED = "Câu trả lời bị ngắt giữa chừng. Bạn thử hỏi lại nhé.";

function load(key: string): ChatMessage[] {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "[]") as ChatMessage[];
  } catch {
    return [];
  }
}

/** One conversation, kept in this browser tab only (never on the server). */
export function useCoachChat(userId: string) {
  const storageKey = `coach:${userId}`;
  const queryClient = useQueryClient();
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const abort = React.useRef<AbortController | null>(null);

  // Read after mount: sessionStorage does not exist while rendering on the server.
  React.useEffect(() => {
    setMessages(load(storageKey));
    return () => abort.current?.abort();
  }, [storageKey]);

  function keep(next: ChatMessage[]) {
    setMessages(next);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Storage full or blocked: the chat still works until a reload.
    }
  }

  function setRemaining(remaining: number) {
    queryClient.setQueryData<AssistantStatus>(STATUS_KEY, (s) => (s ? { ...s, remaining } : s));
  }

  /** Resolves to false when there was no answer, so the caller can put the
   * question back into the input. */
  async function send(question: string, lessonId: string | null): Promise<boolean> {
    const before = messages;
    const asked: ChatMessage[] = [...before, { role: "user", content: question }];
    const controller = new AbortController();
    abort.current = controller;
    setMessages(asked);
    setPending(true);
    setError(null);

    let answer = "";
    let failure: string | null = INTERRUPTED;
    try {
      const body = await api.stream(
        "/api/me/assistant/chat",
        { messages: asked.slice(-MAX_TURNS), lesson_id: lessonId },
        controller.signal,
      );
      for await (const event of readChatEvents(body)) {
        if (event.type === "delta") {
          answer += event.text;
          setMessages([...asked, { role: "assistant", content: answer }]);
        } else {
          setRemaining(event.remaining);
          failure = event.type === "error" ? event.message : null;
        }
      }
    } catch (err) {
      if (controller.signal.aborted) failure = null;
      // The backend's own message: it says e.g. that today's limit is used up.
      else if (err instanceof ClientApiError) failure = err.message;
      if (err instanceof ClientApiError && err.code === "ASSISTANT_LIMIT") setRemaining(0);
    }

    if (abort.current === controller) abort.current = null;
    keep(answer.trim() ? [...asked, { role: "assistant", content: answer }] : before);
    setError(failure);
    setPending(false);
    return answer.trim() !== "";
  }

  return {
    messages,
    pending,
    error,
    send,
    stop: () => abort.current?.abort(),
    clear: () => {
      keep([]);
      setError(null);
    },
  };
}
