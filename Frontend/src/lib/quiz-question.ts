/** A reading question is stored as "passage, blank line, prompt". */
export function splitQuestion(content: string) {
  const at = content.lastIndexOf("\n\n");
  return at < 0
    ? { passage: "", prompt: content }
    : { passage: content.slice(0, at), prompt: content.slice(at + 2) };
}
