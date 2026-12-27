import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StudyCoach } from "@/components/coach/study-coach";

const LESSON = "7b2714f2-b785-4306-89f3-64c2bd8d2f33";
let pathname = "/categories";
let reply: () => Response;
const chatBodies: unknown[] = [];

vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

function sse(...events: object[]) {
  return new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""));
}

function show(isVip = true) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StudyCoach userId="u1" fullName="Trần Thử Nghiệm" isVip={isVip} />
    </QueryClientProvider>,
  );
}

async function ask(text: string) {
  fireEvent.click(screen.getByRole("button", { name: "Hỏi Leo" }));
  const input = await screen.findByLabelText("Câu hỏi cho Leo");
  fireEvent.change(input, { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Gửi" }));
  return input;
}

describe("StudyCoach", () => {
  beforeEach(() => {
    pathname = "/categories";
    sessionStorage.clear();
    chatBodies.length = 0;
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        if (url === "/api/me/assistant")
          return Response.json({ enabled: true, daily_limit: 50, remaining: 10 });
        if (url === "/api/me/recommendations")
          return Response.json([{ lesson_id: LESSON, title: "Câu điều kiện", level: "easy" }]);
        chatBodies.push(JSON.parse(init.body as string));
        return reply();
      }),
    );
  });

  it("streams an answer, links the lesson and counts the message", async () => {
    pathname = `/lessons/${LESSON}`;
    reply = () =>
      sse(
        { type: "delta", text: "Ôn lại " },
        { type: "delta", text: `[Câu điều kiện](/lessons/${LESSON})` },
        { type: "done", remaining: 9 },
      );
    show();
    await ask("Học gì?");

    expect(await screen.findByRole("link", { name: "Câu điều kiện" })).toHaveAttribute(
      "href",
      `/lessons/${LESSON}`,
    );
    expect(await screen.findByText(/Còn 9\/50 tin/)).toBeInTheDocument();
    expect(chatBodies).toEqual([
      { messages: [{ role: "user", content: "Học gì?" }], lesson_id: LESSON },
    ]);
    expect(JSON.parse(sessionStorage.getItem("coach:u1")!)).toHaveLength(2);
  });

  it("gives the question back when there is no answer", async () => {
    reply = () => sse({ type: "error", message: "Trợ lý chưa trả lời được.", remaining: 10 });
    show();
    const input = await ask("Học gì?");

    expect(await screen.findByRole("alert")).toHaveTextContent("Trợ lý chưa trả lời được.");
    await waitFor(() => expect(input).toHaveValue("Học gì?"));
    expect(JSON.parse(sessionStorage.getItem("coach:u1")!)).toEqual([]);
  });

  it("offers VIP instead of a chat to a normal account", () => {
    show(false);
    fireEvent.click(screen.getByRole("button", { name: "Hỏi Leo" }));
    expect(screen.getByRole("link", { name: /Nâng cấp VIP/ })).toHaveAttribute("href", "/checkout");
    expect(screen.queryByLabelText("Câu hỏi cho Leo")).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalledWith("/api/me/assistant", expect.anything());
  });

  it("greets by name, then points to the next lesson, until told to be quiet", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      show();
      await act(() => vi.advanceTimersByTimeAsync(1_600));
      expect(screen.getByText(/Chào Nghiệm, mình là Leo/)).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(9_000));
      expect(screen.queryByText(/mình là Leo/)).not.toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(30_000));
      expect(screen.getByRole("link", { name: /Câu điều kiện/ })).toHaveAttribute(
        "href",
        `/lessons/${LESSON}`,
      );
      fireEvent.click(screen.getByRole("button", { name: "Cho Leo im lặng" }));
      await act(() => vi.advanceTimersByTimeAsync(60_000));
      expect(screen.queryByRole("link")).not.toBeInTheDocument();
      expect(sessionStorage.getItem("coach:muted")).toBe("1");
    } finally {
      vi.useRealTimers();
    }
  });

  it("is not there during a quiz", () => {
    pathname = "/quiz/1";
    show();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
