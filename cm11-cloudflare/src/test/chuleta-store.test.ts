import { describe, expect, it } from "vitest";
import {
  findChuleta,
  hasUnsavedText,
  parseDraft,
  parseSaved,
  removeChuleta,
  saveChuleta,
  type Draft,
} from "@/lib/chuleta-store";

const draft = (text: string): Draft => ({ text, fontSize: "normal", lastLine: false, copies: 1 });

describe("saved chuletas", () => {
  it("keeps several chuletas by name and finds each one again", () => {
    const one = saveChuleta([], "Historia Tema 3", draft("La Revolución francesa"));
    const two = saveChuleta(one ?? [], "Fórmula Física", draft("F = m·a"));
    expect(two?.map((c) => c.name)).toEqual(["Historia Tema 3", "Fórmula Física"]);
    expect(findChuleta(two ?? [], "  fórmula   física ")?.text).toBe("F = m·a");
  });

  it("replaces the chuleta when the name already exists instead of duplicating it", () => {
    const one = saveChuleta([], "Historia Tema 3", draft("viejo")) ?? [];
    const two = saveChuleta(one, "historia tema 3", { ...draft("nuevo"), fontSize: "compacta", copies: 4 });
    expect(two).toHaveLength(1);
    expect(two?.[0]).toMatchObject({ text: "nuevo", fontSize: "compacta", copies: 4 });
  });

  it("refuses to save without a name or without text", () => {
    expect(saveChuleta([], "   ", draft("algo"))).toBeNull();
    expect(saveChuleta([], "Tema 1", draft("  "))).toBeNull();
  });

  it("removes only the named chuleta", () => {
    const list = saveChuleta(saveChuleta([], "A", draft("a")) ?? [], "B", draft("b")) ?? [];
    expect(removeChuleta(list, "a").map((c) => c.name)).toEqual(["B"]);
  });

  it("warns about unsaved text only when it is not in any saved chuleta", () => {
    const list = saveChuleta([], "A", draft("texto guardado")) ?? [];
    expect(hasUnsavedText(list, draft("texto guardado"))).toBe(false);
    expect(hasUnsavedText(list, draft("texto nuevo"))).toBe(true);
    expect(hasUnsavedText(list, draft(""))).toBe(false);
  });
});

describe("draft read back from the browser", () => {
  it("restores text and settings, and survives a JSON round trip", () => {
    const d: Draft = { text: "hola", fontSize: "compacta", lastLine: true, copies: 7 };
    expect(parseDraft(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });

  it("ignores broken data and falls back to safe settings", () => {
    expect(parseDraft("nope")).toBeNull();
    expect(parseDraft({ fontSize: "normal" })).toBeNull();
    expect(parseDraft({ text: "x", fontSize: "gigante", copies: 99 })).toEqual({
      text: "x",
      fontSize: "normal",
      lastLine: false,
      copies: 16,
    });
    expect(parseSaved([{ name: "A", text: "a" }, { text: "sin nombre" }, 5])).toHaveLength(1);
  });
});
