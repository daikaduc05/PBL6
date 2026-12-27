import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

// Lesson bodies are authored in Markdown by editors (headings, bullet lists
// with nested examples, **bold** collocations, *italic* labels). The page
// used to split on blank lines only, so a "## heading\n- item" block came
// out as one giant heading with the asterisks still in it. This renders the
// subset editors actually use. It builds React elements — never
// dangerouslySetInnerHTML — so lesson text can't inject markup.

type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; ordered: boolean; items: ListItem[] }
  | { kind: "quote"; text: string }
  | { kind: "code"; text: string }
  | { kind: "table"; header: string[]; rows: string[][] }
  | { kind: "rule" };

interface ListItem {
  text: string;
  children: ListItem[];
  ordered: boolean;
}

const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

function splitRow(line: string) {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());
}

function parse(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();

    if (trimmed === "") {
      i++;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.trim().startsWith("```")) buf.push(lines[i++]!);
      i++;
      blocks.push({ kind: "code", text: buf.join("\n") });
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      blocks.push({ kind: "heading", level: heading[1]!.length, text: heading[2]!.trim() });
      i++;
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(trimmed.replace(/\s/g, ""))) {
      blocks.push({ kind: "rule" });
      i++;
      continue;
    }

    if (trimmed.startsWith("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1]!)) {
      const header = splitRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith("|")) rows.push(splitRow(lines[i++]!));
      blocks.push({ kind: "table", header, rows });
      continue;
    }

    if (trimmed.startsWith(">")) {
      const buf: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith(">")) {
        buf.push(lines[i++]!.trim().replace(/^>\s?/, ""));
      }
      blocks.push({ kind: "quote", text: buf.join(" ") });
      continue;
    }

    if (LIST_RE.test(line)) {
      // Each stack entry is one list level: the indent its items sit at.
      const root: ListItem[] = [];
      const firstIndent = LIST_RE.exec(line)![1]!.length;
      const stack: { indent: number; items: ListItem[] }[] = [{ indent: firstIndent, items: root }];
      while (i < lines.length) {
        const l = lines[i]!;
        const m = LIST_RE.exec(l);
        const top = stack[stack.length - 1]!;
        if (!m) {
          // An indented wrapped line continues the previous item.
          const prev = top.items[top.items.length - 1];
          if (l.trim() !== "" && /^\s+/.test(l) && prev) {
            prev.text += " " + l.trim();
            i++;
            continue;
          }
          break;
        }
        const indent = m[1]!.replace(/\t/g, "  ").length;
        while (stack.length > 1 && indent < stack[stack.length - 1]!.indent) stack.pop();
        const level = stack[stack.length - 1]!;
        const prev = level.items[level.items.length - 1];
        const item: ListItem = { text: m[3]!, children: [], ordered: /\d/.test(m[2]!) };
        if (indent > level.indent && prev) {
          prev.children.push(item);
          stack.push({ indent, items: prev.children });
        } else {
          level.items.push(item);
        }
        i++;
      }
      blocks.push({ kind: "list", ordered: root[0]?.ordered ?? false, items: root });
      continue;
    }

    // Paragraph: consecutive plain lines, joined as soft breaks.
    const buf: string[] = [];
    while (i < lines.length) {
      const l = lines[i]!;
      const t = l.trim();
      if (
        t === "" ||
        /^#{1,6}\s/.test(t) ||
        LIST_RE.test(l) ||
        t.startsWith(">") ||
        t.startsWith("```")
      ) {
        break;
      }
      buf.push(t);
      i++;
    }
    blocks.push({ kind: "paragraph", text: buf.join("\n") });
  }
  return blocks;
}

// ---- Inline: **bold**, *italic* / _italic_, `code`, [text](https://…) and
// [text](/lessons/<id>), which the study coach uses to point at a lesson ----

const INLINE_RE =
  /(\*\*([^*]+?)\*\*|__([^_]+?)__|`([^`]+?)`|\*([^*\s][^*]*?)\*|_([^_\s][^_]*?)_|\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/lessons\/[0-9a-f-]{36})\))/g;

function inline(text: string, keyPrefix = ""): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(...softBreaks(text.slice(last, idx), `${keyPrefix}t${n}`));
    const k = `${keyPrefix}i${n++}`;
    if (m[2] ?? m[3]) {
      out.push(
        <strong key={k} className="font-extrabold text-primary-deep">
          {inline((m[2] ?? m[3])!, k)}
        </strong>,
      );
    } else if (m[4]) {
      out.push(
        <code
          key={k}
          className="rounded-sm bg-surface-2 px-1.5 py-0.5 font-mono text-[0.9em] text-text"
        >
          {m[4]}
        </code>,
      );
    } else if (m[5] ?? m[6]) {
      out.push(<em key={k}>{inline((m[5] ?? m[6])!, k)}</em>);
    } else if (m[7] && m[8]?.startsWith("/")) {
      out.push(
        <Link
          key={k}
          href={m[8]}
          className="font-medium text-primary underline decoration-primary/30 hover:decoration-primary"
        >
          {m[7]}
        </Link>,
      );
    } else if (m[7] && m[8]) {
      out.push(
        <a
          key={k}
          href={m[8]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary underline decoration-primary/30 hover:decoration-primary"
        >
          {m[7]}
        </a>,
      );
    }
    last = idx + m[0].length;
  }
  if (last < text.length) out.push(...softBreaks(text.slice(last), `${keyPrefix}t${n}`));
  return out;
}

function softBreaks(text: string, key: string): React.ReactNode[] {
  const parts = text.split("\n");
  return parts.flatMap((p, i) => (i === 0 ? [p] : [<br key={`${key}-${i}`} />, p]));
}

/** Plain-text excerpt for cards: markdown syntax stripped, whitespace collapsed. */
export function markdownExcerpt(md: string, max = 180): string {
  const text = md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#{1,6}\s+.*$/gm, " ")
    .replace(/^\s*([-*+]|\d+[.)])\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`>|#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? text.slice(0, max).replace(/\s+\S*$/, "") + "…" : text;
}

function List({
  items,
  ordered,
  depth = 0,
}: {
  items: ListItem[];
  ordered: boolean;
  depth?: number;
}) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag
      className={cn(
        "space-y-2 pl-6 marker:text-primary/70",
        ordered ? "list-decimal marker:font-semibold" : "list-disc",
        depth > 0 && "mt-2 text-text-muted",
      )}
    >
      {items.map((it, i) => (
        <li key={i} className="pl-1">
          {inline(it.text)}
          {it.children.length > 0 && (
            <List items={it.children} ordered={it.children[0]!.ordered} depth={depth + 1} />
          )}
        </li>
      ))}
    </Tag>
  );
}

export function LessonBody({ markdown, className }: { markdown: string; className?: string }) {
  const blocks = React.useMemo(() => parse(markdown), [markdown]);

  return (
    <div className={cn("max-w-[72ch] space-y-5 text-body-lg text-text", className)}>
      {blocks.map((b, i) => {
        switch (b.kind) {
          case "heading": {
            // The page already owns the only <h1>: body "#" and "##" are
            // section titles (h2), "###" and deeper are sub-sections (h3).
            if (b.level <= 2) {
              return (
                <h2 key={i} className="pt-6 text-h2 tracking-[-0.01em] text-text first:pt-0">
                  {inline(b.text)}
                </h2>
              );
            }
            return (
              <h3 key={i} className="pt-3 text-h3 text-text">
                {inline(b.text)}
              </h3>
            );
          }
          case "paragraph":
            return <p key={i}>{inline(b.text)}</p>;
          case "list":
            return <List key={i} items={b.items} ordered={b.ordered} />;
          case "quote":
            return (
              <blockquote
                key={i}
                className="rounded-md border border-primary/15 bg-primary/5 px-5 py-4 text-text"
              >
                {inline(b.text)}
              </blockquote>
            );
          case "code":
            return (
              <pre
                key={i}
                className="overflow-x-auto rounded-md border border-border bg-surface-2 p-4 font-mono text-sm leading-6"
              >
                <code>{b.text}</code>
              </pre>
            );
          case "table":
            return (
              <div key={i} className="overflow-x-auto rounded-md border border-border">
                <table className="w-full border-collapse text-left text-body-sm">
                  <thead className="bg-surface-2">
                    <tr>
                      {b.header.map((h, j) => (
                        <th key={j} className="px-4 py-2.5 font-semibold text-text">
                          {inline(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j} className="border-t border-border">
                        {r.map((c, k) => (
                          <td key={k} className="px-4 py-2.5 align-top">
                            {inline(c)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "rule":
            return <hr key={i} className="border-border" />;
        }
      })}
    </div>
  );
}
