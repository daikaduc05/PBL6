// Leo's chat, as Frontend/src/hooks/use-coach.ts and lib/chat-stream.ts.
import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { ApiError, postStream } from "@/lib/api";
import { ASSISTANT_STATUS_KEY } from "@/lib/queries";
import type { AssistantStatus, ChatEvent, ChatMessage } from "@/types/api";

/** The backend accepts at most this many messages; older ones are dropped
 * from the request but stay on screen. */
const MAX_TURNS = 12;
const INTERRUPTED = "Câu trả lời bị ngắt giữa chừng. Bạn thử hỏi lại nhé.";

/** Reads the coach's server-sent events. Network chunks can cut an event (or
 * a Vietnamese letter) in half, so text is buffered until the blank line
 * that ends each event. */
export async function* readChatEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = buffer.indexOf("\n\n")) !== -1) {
        const event = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        // Lines starting with ":" are keep-alive comments.
        if (event.startsWith("data: ")) yield JSON.parse(event.slice(6)) as ChatEvent;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

/** One conversation per account, kept in memory while the app runs (never on
 * the server), so leaving the chat screen and coming back keeps it. */
const conversations = new Map<string, ChatMessage[]>();

export function useCoachChat(userId: string) {
  const queryClient = useQueryClient();
  const [messages, setMessages] = React.useState<ChatMessage[]>(() => conversations.get(userId) ?? []);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const abort = React.useRef<AbortController | null>(null);

  React.useEffect(() => () => abort.current?.abort(), []);

  function keep(next: ChatMessage[]) {
    conversations.set(userId, next);
    setMessages(next);
  }

  function setRemaining(remaining: number) {
    queryClient.setQueryData<AssistantStatus>(ASSISTANT_STATUS_KEY, (s) => (s ? { ...s, remaining } : s));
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
      const body = await postStream(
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
      else if (err instanceof ApiError) failure = err.message;
      if (err instanceof ApiError && err.code === "ASSISTANT_LIMIT") setRemaining(0);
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
