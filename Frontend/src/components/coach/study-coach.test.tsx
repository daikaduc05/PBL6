import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StudyCoach } from "@/components/coach/study-coach";
import { askLeo } from "@/lib/ask-leo";

const LESSON = "7b2714f2-b785-4306-89f3-64c2bd8d2f33";
let pathname = "/categories";
let reply: () => Response;
const chatBodies: { messages: { role: string; content: string }[] }[] = [];
const saved: unknown[] = [];
let roadmap: object | null = null;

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
    saved.length = 0;
    roadmap = null;
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        if (url === "/api/me/assistant")
          return Response.json({ enabled: true, daily_limit: 50, remaining: 10 });
        if (url === "/api/me/recommendations")
          return Response.json([{ lesson_id: LESSON, title: "Câu điều kiện", level: "easy" }]);
        if (url === "/api/me/roadmap") {
          if (init.method === "PUT") {
            const body = JSON.parse(init.body as string);
            saved.push(body);
            roadmap = { goal: body.goal, lessons: [{ lesson_id: LESSON }] };
          }
          return Response.json(roadmap);
        }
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
      { messages: [{ role: "user", content: "Học gì?" }], lesson_id: LESSON, roadmaps: true },
    ]);
    expect(JSON.parse(sessionStorage.getItem("coach:u1")!)).toHaveLength(2);
  });

  it("saves a proposed roadmap only once the learner agrees", async () => {
    const lessons = [{ lesson_id: LESSON, title: "Câu điều kiện", level: "easy" }];
    reply = () =>
      sse({ type: "roadmap", goal: "TOEIC 700", lessons }, { type: "done", remaining: 9 });
    show();
    const input = await ask("Đề xuất lộ trình");

    const accept = await screen.findByRole("button", { name: "Dùng lộ trình này" });
    expect(saved).toEqual([]);
    fireEvent.click(accept);
    expect(await screen.findByRole("link", { name: "Xem lộ trình" })).toHaveAttribute(
      "href",
      "/roadmap",
    );
    expect(saved).toEqual([{ goal: "TOEIC 700", lesson_ids: [LESSON] }]);

    // The next question tells Leo what was on the card.
    fireEvent.change(input, { target: { value: "Đổi bài 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi" }));
    await waitFor(() => expect(chatBodies).toHaveLength(2));
    expect(chatBodies[1].messages[1].content).toContain("1. Câu điều kiện");
  });

  it("opens with a question another page asks", async () => {
    show();
    act(() => askLeo("Mục tiêu của mình: IELTS 6.5"));
    expect(await screen.findByLabelText("Câu hỏi cho Leo")).toHaveValue(
      "Mục tiêu của mình: IELTS 6.5",
    );
    expect(chatBodies).toEqual([]);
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
