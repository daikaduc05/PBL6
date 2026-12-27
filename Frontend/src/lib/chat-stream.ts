import type { ChatEvent } from "@/types/coach";

/** Reads the study coach's server-sent events. Network chunks can cut an
 * event (or a Vietnamese letter) in half, so text is buffered until the
 * blank line that ends each event. */
export async function* readChatEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = body
    .pipeThrough(new TextDecoderStream() as never)
    .getReader() as ReadableStreamDefaultReader<string>;
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += value;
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
