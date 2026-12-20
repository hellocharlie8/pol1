// What the editor keeps in this browser: the draft being written and the chuletas saved by name.
// Pure functions, no storage access, so they can be tested and run during SSR.
import { clampCopies, type FontSize } from "@/lib/chuleta-layout";

export type Draft = { text: string; fontSize: FontSize; lastLine: boolean; copies: number };
export type SavedChuleta = Draft & { name: string };

export const MAX_NAME = 40;
const MAX_TEXT = 20000;

export function cleanName(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, MAX_NAME).trim();
}

const sameName = (a: string, b: string) => a.toLocaleLowerCase("es") === b.toLocaleLowerCase("es");

// Anything read back from storage is untrusted: unknown shapes give null.
export function parseDraft(raw: unknown): Draft | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { text, fontSize, lastLine, copies } = raw as Record<string, unknown>;
  if (typeof text !== "string") return null;
  return {
    text: text.slice(0, MAX_TEXT),
    fontSize: fontSize === "compacta" ? "compacta" : "normal",
    lastLine: lastLine === true,
    copies: clampCopies(typeof copies === "number" ? copies : 1),
  };
}

export function parseSaved(raw: unknown): SavedChuleta[] {
  if (!Array.isArray(raw)) return [];
  let list: SavedChuleta[] = [];
  for (const item of raw as unknown[]) {
    const draft = parseDraft(item);
    const name = (item as { name?: unknown } | null)?.name;
    if (!draft || typeof name !== "string") continue;
    list = saveChuleta(list, name, draft) ?? list;
  }
  return list;
}

// Saving under a name that already exists replaces that chuleta; a new name goes to the end.
// Returns null when there is no name or no text to save.
export function saveChuleta(list: SavedChuleta[], rawName: string, draft: Draft): SavedChuleta[] | null {
  const name = cleanName(rawName);
  if (!name || !draft.text.trim()) return null;
  const entry: SavedChuleta = { ...draft, name };
  return list.some((c) => sameName(c.name, name))
    ? list.map((c) => (sameName(c.name, name) ? entry : c))
    : [...list, entry];
}

export function findChuleta(list: SavedChuleta[], rawName: string): SavedChuleta | undefined {
  const name = cleanName(rawName);
  return list.find((c) => sameName(c.name, name));
}

export function removeChuleta(list: SavedChuleta[], name: string): SavedChuleta[] {
  return list.filter((c) => !sameName(c.name, name));
}

// True when opening another chuleta would throw away text that is not saved anywhere.
export function hasUnsavedText(list: SavedChuleta[], draft: Draft): boolean {
  const text = draft.text.trim();
  return text !== "" && !list.some((c) => c.text.trim() === text);
}
