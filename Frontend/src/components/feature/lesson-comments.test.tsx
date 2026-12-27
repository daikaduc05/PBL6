import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LessonComments } from "@/components/feature/lesson-comments";
import type { UserProfile } from "@/types/api";
import type { LessonComment } from "@/types/content";

function comment(id: string, userId: string, replies: LessonComment[] = []): LessonComment {
  return {
    id,
    lesson_id: "l1",
    user_id: userId,
    author_name: `Name ${userId}`,
    parent_id: null,
    content: `Text ${id}`,
    created_at: "2026-12-27T00:00:00Z",
    replies,
  };
}

const fetchMock = vi.fn();

function show(id: string, role: UserProfile["role"]) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LessonComments lessonId="l1" viewer={{ id, role }} />
    </QueryClientProvider>,
  );
}

describe("LessonComments", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (_path: string, init: RequestInit) =>
      init.method === "DELETE"
        ? new Response(null, { status: 204 })
        : Response.json(
            init.method === "POST"
              ? comment("new", "me")
              : [comment("a", "me", [comment("b", "other")])],
          ),
    );
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("lets a learner delete only their own comment", async () => {
    show("me", "CUSTOMER");
    expect(await screen.findByText("Text b")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Xoá" })).toHaveLength(1);
  });

  it("lets an editor delete anyone's comment after confirming", async () => {
    show("staff", "EDITOR");
    await screen.findByText("Text b");
    const buttons = screen.getAllByRole("button", { name: "Xoá" });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[1]!);
    expect(fetchMock).not.toHaveBeenCalledWith("/api/comments/b", expect.anything());
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Xoá" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/comments/b",
        expect.objectContaining({ method: "DELETE" }),
      ),
    );
  });

  it("posts a reply under its comment", async () => {
    show("me", "CUSTOMER");
    fireEvent.click(await screen.findByRole("button", { name: "Trả lời" }));
    const input = screen.getByRole("textbox", { name: "Trả lời Name me" });
    fireEvent.change(input, { target: { value: " Cảm ơn " } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/lessons/l1/comments",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ content: "Cảm ơn", parent_id: "a" }),
        }),
      ),
    );
  });
});
