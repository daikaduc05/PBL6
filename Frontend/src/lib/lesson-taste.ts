// A few real lines lifted from a lesson body, so a lesson card can show what
// is inside the lesson rather than only its title. Lesson bodies are
// markdown written by editors in a handful of recurring shapes:
//   - **May I see your passport?** (Cho tôi xem hộ chiếu ...)
//   1. **Conduct a survey:** Tiến hành một cuộc khảo sát
//   - itinerary (n): hành trình, lịch trình
//   - *Example:* She **is reading** a book right now.
//   - Hiện tại đơn (Present Simple) -> Quá khứ đơn (Past Simple)
// Anything else is ignored. VIP bodies come back as a placeholder sentence
// and yield nothing.

export interface TasteLine {
  /** The English side, markdown stripped. */
  en: string;
  /** Vietnamese meaning, when the lesson gives one. */
  vi?: string;
  /** Part of speech for a vocabulary entry, e.g. "n", "v". */
  pos?: string;
  /** The bolded words inside an example sentence, to highlight. */
  mark?: string;
  /** For a "this becomes that" rule (Can -> Could): what `en` turns into. */
  to?: string;
}

const strip = (s: string) => s.replace(/\*\*|__|\*|`/g, "").trim();

// Vietnamese letters outside plain ASCII; a side with these is not English.
const VIET = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

/** One side of an arrow rule in English: the bracketed English name when
 * the side is Vietnamese with one, else the side itself if it is English. */
function englishSide(side: string): string | null {
  const s = strip(side);
  if (!VIET.test(s)) return s;
  const inner = s.match(/\(([^)]+)\)/)?.[1];
  return inner && !VIET.test(inner) ? inner.trim() : null;
}

function parseLine(raw: string): TasteLine | null {
  const line = raw.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "");
  if (line === raw.trim() && !/^\s*(?:[-*+]|\d+\.)\s/.test(raw)) return null;

  // *Example:* She **is reading** a book right now.
  const example = line.match(/^\*?Example:?\*?:?\s*(.+)$/i);
  if (example) {
    const body = example[1]!;
    const mark = body.match(/\*\*(.+?)\*\*/)?.[1];
    return { en: strip(body), mark: mark ? strip(mark) : undefined };
  }

  // **English:** Vietnamese   |   **English** (Vietnamese)
  const bold = line.match(/^\*\*(.+?)\*\*\s*(.*)$/);
  if (bold) {
    const en = strip(bold[1]!).replace(/:$/, "");
    let rest = bold[2]!.trim().replace(/^:\s*/, "");
    const paren = rest.match(/^\((.+)\)\.?$/);
    if (paren) rest = paren[1]!;
    return { en, vi: strip(rest) || undefined };
  }

  // Can -> Could   |   Hiện tại đơn (Present Simple) -> Quá khứ đơn (Past Simple)
  const arrow = line.split(/\s*(?:->|→)\s*/);
  if (arrow.length === 2) {
    const [from, to] = arrow.map(englishSide);
    return from && to ? { en: from, to } : null;
  }

  // itinerary (n): hành trình   |   grill (n, v): nướng
  const vocab = line.match(/^([A-Za-z][A-Za-z' /-]*?)\s*\(([a-z.,\s]+)\)\s*:\s*(.+)$/);
  if (vocab) return { en: vocab[1]!.trim(), pos: vocab[2]!.trim(), vi: strip(vocab[3]!) };

  return null;
}

/** Lines worth showing on a card, in the order the lesson teaches them: at
 * most `max`, and fewer when they are long so the card stays a glance.
 * Empty when the body is locked or has none of the shapes. */
export function lessonTaste(body: string | null | undefined, max = 3): TasteLine[] {
  if (!body) return [];
  const out: TasteLine[] = [];
  let chars = 0;
  for (const raw of body.split("\n")) {
    const t = parseLine(raw);
    // Too short to mean anything, or too long for a card line.
    if (!t || t.en.length < 2 || t.en.length > 90) continue;
    // A rule pair has to fit on one line of the card.
    if (t.to && t.en.length + t.to.length > 28) continue;
    const size = t.en.length + (t.vi?.length ?? 0) + (t.to?.length ?? 0);
    if (out.length > 0 && chars + size > 150) break;
    out.push(t);
    chars += size;
    if (out.length >= max) break;
  }
  return out;
}

/** "Từ vựng TOEIC: Nhà hàng & Ẩm thực" → kicker "Từ vựng TOEIC", rest as the
 * headline. Titles without a colon stay whole. */
export function splitTitle(title: string): { kicker?: string; main: string } {
  const i = title.indexOf(":");
  if (i <= 0 || i > 40) return { main: title };
  const main = title.slice(i + 1).trim();
  return main ? { kicker: title.slice(0, i).trim(), main } : { main: title };
}
