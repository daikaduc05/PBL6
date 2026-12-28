import { contentApi } from "@/lib/backend-client";
import type { SessionUser } from "@/lib/session";
import type { Lesson, LessonListResponse } from "@/types/content";

const PAGE_SIZE = 100;
const MAX_PAGES = 50;

/** Every lesson that matches, not just the first page: the content service
 * returns at most 100 at a time, newest first, so older ones went missing. */
export async function fetchAllLessons(
  user: SessionUser,
  filters: Record<string, string> = {},
): Promise<Lesson[]> {
  const lessons: Lesson[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const query = new URLSearchParams({ ...filters, page: String(page), size: String(PAGE_SIZE) });
    const { items } = await contentApi.get<LessonListResponse>(`/lessons?${query}`, { user });
    lessons.push(...items);
    if (items.length < PAGE_SIZE) break;
  }
  return lessons;
}
