import { describe, expect, it } from "vitest";
import { lessonTaste, splitTitle } from "./lesson-taste";

describe("lessonTaste", () => {
  it("reads bold phrases with a colon or a bracketed meaning", () => {
    const body = [
      "## Danh sách",
      "1. **Conduct a survey:** Tiến hành một cuộc khảo sát",
      "- **May I see your passport?** (Cho tôi xem hộ chiếu được không?)",
    ].join("\n");
    expect(lessonTaste(body)).toEqual([
      { en: "Conduct a survey", vi: "Tiến hành một cuộc khảo sát" },
      { en: "May I see your passport?", vi: "Cho tôi xem hộ chiếu được không?" },
    ]);
  });

  it("reads vocabulary entries and example sentences", () => {
    const body = [
      "- itinerary (n): hành trình, lịch trình",
      "  - *Example:* She **is reading** a book right now.",
      "- Please install the update.",
    ].join("\n");
    expect(lessonTaste(body)).toEqual([
      { en: "itinerary", pos: "n", vi: "hành trình, lịch trình" },
      { en: "She is reading a book right now.", mark: "is reading" },
    ]);
  });

  it("reads tense and word change rules in English", () => {
    const body = [
      "- Hiện tại đơn (Present Simple) -> Quá khứ đơn (Past Simple)",
      "- Can -> Could",
      "- Hôm nay -> Hôm đó",
    ].join("\n");
    expect(lessonTaste(body)).toEqual([
      { en: "Present Simple", to: "Past Simple" },
      { en: "Can", to: "Could" },
    ]);
  });

  it("gives nothing for a locked VIP body", () => {
    expect(lessonTaste("Nội dung này dành riêng cho tài khoản VIP.")).toEqual([]);
    expect(lessonTaste(null)).toEqual([]);
  });

  it("stops at the limit", () => {
    const body = ["- bill (n): hóa đơn", "- chef (n): đầu bếp", "- dish (n): món ăn"].join("\n");
    expect(lessonTaste(body, 2)).toHaveLength(2);
  });
});

describe("splitTitle", () => {
  it("splits a kicker before the colon", () => {
    expect(splitTitle("Từ vựng TOEIC: Nhà hàng & Ẩm thực")).toEqual({
      kicker: "Từ vựng TOEIC",
      main: "Nhà hàng & Ẩm thực",
    });
    expect(splitTitle("Hiện tại tiếp diễn")).toEqual({ main: "Hiện tại tiếp diễn" });
  });
});
