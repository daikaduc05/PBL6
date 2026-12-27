import { describe, expect, it } from "vitest";
import { readChatEvents } from "@/lib/chat-stream";

describe("readChatEvents", () => {
  it("puts events back together however the network cut them", async () => {
    const wire = new TextEncoder().encode(
      ': ok\n\ndata: {"type":"delta","text":"Học tiếp"}\n\ndata: {"type":"done","remaining":3}\n\n',
    );
    // One byte per chunk also splits the multi-byte Vietnamese letters.
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        wire.forEach((b) => c.enqueue(new Uint8Array([b])));
        c.close();
      },
    });
    const events = [];
    for await (const e of readChatEvents(body)) events.push(e);
    expect(events).toEqual([
      { type: "delta", text: "Học tiếp" },
      { type: "done", remaining: 3 },
    ]);
  });
});
