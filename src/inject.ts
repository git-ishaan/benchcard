import { readFileSync, writeFileSync } from "node:fs";
import { UserError } from "./model.js";

const START = /<!--\s*benchcard:start(?:\s+id=([\w.-]+))?\s*-->/g;
const END = "<!-- benchcard:end -->";

/**
 * Replaces the content between `<!-- benchcard:start -->` and `<!-- benchcard:end -->` in a
 * Markdown (or HTML) file. With `id`, targets `<!-- benchcard:start id=<id> -->`, so one file can
 * hold several cards. Returns whether the file changed.
 */
export function injectIntoFile(path: string, content: string, id?: string): boolean {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new UserError(`--inject: cannot read ${path}. Create the file first, with the benchcard markers in it.`);
  }
  const updated = injectIntoText(text, content, id, path);
  if (updated === text) return false;
  writeFileSync(path, updated);
  return true;
}

export function injectIntoText(text: string, content: string, id: string | undefined, label = "the file"): string {
  const starts = [...text.matchAll(START)];
  const match = starts.find((m) => (m[1] ?? undefined) === id);
  const marker = id === undefined ? "<!-- benchcard:start -->" : `<!-- benchcard:start id=${id} -->`;
  if (!match || match.index === undefined) {
    const found = starts.map((m) => m[0]).join(", ");
    throw new UserError(
      `No ${marker} marker in ${label}${found ? ` (found: ${found})` : ""}. Add these two lines where the card should go:\n\n${marker}\n${END}`,
    );
  }
  const from = match.index + match[0].length;
  const to = text.indexOf(END, from);
  if (to === -1) throw new UserError(`${marker} in ${label} has no matching ${END} after it.`);
  return `${text.slice(0, from)}\n${content.trim()}\n${text.slice(to)}`;
}
