import { describe, expect, it } from "vitest";
import { courses, progress, locate, nextCourse } from "./courses";

describe("course roadmap", () => {
  it("groups 108 unique lessons in six ordered courses", () => {
    expect(courses).toHaveLength(6);
    expect(new Set(courses.flatMap((c) => c.lessons.map((l) => l.id))).size).toBe(108);
    for (const c of courses) {
      expect(c.lessons).toHaveLength(18);
      expect(locate(c.lessons[0].id)?.previous).toBeUndefined();
      expect(locate(c.lessons[17].id)?.next).toBeUndefined();
      expect(locate(c.lessons[2].id)?.next).toEqual(c.lessons[3]);
    }
    expect(nextCourse(courses[0])).toBe(courses[1]);
    expect(nextCourse(courses[2])).toBeUndefined();
    expect(locate("unrelated")).toBeUndefined();
  });
  it("resumes at the first missed or failed lesson", () => {
    const c = courses[0];
    const history = c.lessons.map(({ id }) => ({
      id,
      lesson_id: id,
      user_id: "u",
      completed_at: "",
      highest_score: 80,
    }));
    expect(progress(c, []).current?.number).toBe(1);
    expect(progress(c, history).current).toBeUndefined();
    history[2].highest_score = 79;
    expect(progress(c, history).current?.number).toBe(3);
    expect(progress(c, history).completed).toBe(17);
    expect(progress(c, history.slice(1)).current?.number).toBe(1);
  });
});
