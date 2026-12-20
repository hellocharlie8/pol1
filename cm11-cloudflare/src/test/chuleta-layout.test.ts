import { describe, expect, it } from "vitest";
import {
  BOXES,
  COPY_OPTIONS,
  MAX_COPIES,
  PAGE,
  TILE,
  breakLines,
  clampCopies,
  copyOffsets,
  layoutChuleta,
  remainingMessage,
  withLastLine,
} from "@/lib/chuleta-layout";
import { abbreviate, normalizePair, suggestAbbreviations, upsertPair } from "@/lib/chuleta-abbrev";

const one = () => 1;

describe("chuleta text layout", () => {
  it("splits a word that the line edge cuts with a hyphen, filling the line", () => {
    const lines = breakLines("extraordinariamente", one, 10);
    expect(lines.map((l) => l.text)).toEqual(["extraordi-", "nariamente"]);
    expect(lines[0]?.width).toBe(10);
  });

  it("breaks at a space without a hyphen and stretches every line but the last", () => {
    const lines = breakLines("hola mundo cruel", one, 10);
    expect(lines.map((l) => l.text)).toEqual(["hola mundo", "cruel"]);
    expect(lines.map((l) => l.justify)).toEqual([true, false]);
  });

  it("never lets a line go past the edge", () => {
    const text = "el matrimonio de isabel de castilla y fernando de aragon dio origen a una nueva entidad";
    for (const line of breakLines(text, one, 13)) expect(line.width).toBeLessThanOrEqual(13);
  });

  it("cuts what does not fit and counts the words left out", () => {
    const layout = layoutChuleta("uno dos tres cuatro cinco seis", one, { width: 4, maxLines: 2 });
    expect(layout.lines).toHaveLength(2);
    expect(layout.overflowWords).toBeGreaterThan(0);
    expect(remainingMessage(layout)).toContain("No cabe todo");
  });
});

describe("room left on the chuleta", () => {
  const base = { empty: false, overflowWords: 0 };
  it("says 3/4 when three quarters are free", () => {
    expect(remainingMessage({ ...base, freeRatio: 0.75, wordsLeft: 140 })).toContain("3/4");
  });
  it("says half, 1/2, when half is free", () => {
    const msg = remainingMessage({ ...base, freeRatio: 0.5, wordsLeft: 90 });
    expect(msg).toContain("la mitad");
    expect(msg).toContain("1/2");
  });
  it("counts words when little room is left", () => {
    expect(remainingMessage({ ...base, freeRatio: 0.05, wordsLeft: 10 })).toBe("Te quedan unas 10 palabras.");
  });
  it("says it is full when nothing is left", () => {
    expect(remainingMessage({ ...base, freeRatio: 0, wordsLeft: 0 })).toBe("La chuleta está llena.");
  });
});

describe("chuleta settings", () => {
  it("prints text between ** ** in bold and never prints the asterisks", () => {
    const [line] = breakLines("la **clave** es", one, 40);
    expect(line?.text).toBe("la clave es");
    expect(line?.runs.map((r) => [r.text, r.bold])).toEqual([
      ["la ", false],
      ["clave", true],
      [" es", false],
    ]);
  });

  it("fits more lines with the ultra-compact letter in the same space", () => {
    expect(BOXES.compacta.fontSize).toBeLessThan(BOXES.normal.fontSize);
    expect(BOXES.compacta.maxLines).toBeGreaterThan(BOXES.normal.maxLines);
    const height = (b: typeof BOXES.normal) => (b.maxLines - 1) * b.lineHeight;
    expect(height(BOXES.compacta)).toBeLessThanOrEqual(height(BOXES.normal) + 1);
  });

  it("offers 1, 2, 3 or 4 copies and a custom amount of up to 16", () => {
    expect([...COPY_OPTIONS]).toEqual([1, 2, 3, 4]);
    expect(MAX_COPIES).toBe(16);
    expect(clampCopies(16)).toBe(16);
    expect(clampCopies(40)).toBe(16);
    expect(clampCopies(0)).toBe(1);
    expect(clampCopies(Number.NaN)).toBe(1);
  });

  it.each(["normal", "compacta"] as const)(
    "adds exactly one line inside the label when the last line is used (%s)",
    (size) => {
      const box = BOXES[size];
      const more = withLastLine(box);
      expect(more.maxLines).toBe(box.maxLines + 1);
      const lowestBaseline = more.firstBaseline - (more.maxLines - 1) * more.lineHeight;
      const labelBottom = PAGE.height - (TILE.y + TILE.height);
      expect(lowestBaseline - more.fontSize * 0.25).toBeGreaterThan(labelBottom);
    },
  );

  it.each(Array.from({ length: 15 }, (_, i) => i + 2))("places %i copies inside the A4 without overlapping", (n) => {
    const rects = copyOffsets(n).map(({ ox, oy }) => ({ x: TILE.x + ox, y: TILE.y + oy }));
    expect(rects).toHaveLength(n);
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + TILE.width).toBeLessThanOrEqual(PAGE.width);
      expect(r.y + TILE.height).toBeLessThanOrEqual(PAGE.height);
    }
    rects.forEach((a, i) =>
      rects.slice(i + 1).forEach((b) => {
        expect(Math.abs(a.x - b.x) >= TILE.width || Math.abs(a.y - b.y) >= TILE.height).toBe(true);
      }),
    );
  });

  it("keeps the template sheet as it is with a single copy", () => {
    expect(copyOffsets(1)).toEqual([{ ox: 0, oy: 0 }]);
  });
});

describe("abbreviations", () => {
  it("suggests common abbreviations with how often they appear", () => {
    const found = suggestAbbreviations("Porque también llegó, porque quería. Rápidamente.");
    expect(found).toContainEqual({ from: "porque", to: "xq", count: 2 });
    expect(found).toContainEqual({ from: "también", to: "tb", count: 1 });
    expect(found).toContainEqual({ from: "…mente", to: "…mte", count: 1 });
  });

  it("replaces whole words only and keeps the capital letter", () => {
    expect(abbreviate("Porque aunque porqueriza", "porque")).toBe("Xq aunque porqueriza");
  });

  it("abbreviates everything at once and makes the text shorter", () => {
    const text = "En el siglo XV, por ejemplo, también hubo más de 20 kilómetros";
    expect(abbreviate(text)).toBe("En el s. XV, p.ej., tb hubo + de 20 km");
  });
});

describe("own abbreviations", () => {
  const own = [{ from: "tribunal constitucional", to: "TC" }];

  it("suggests and applies an abbreviation the user added", () => {
    const text = "El Tribunal Constitucional y el tribunal constitucional.";
    expect(suggestAbbreviations(text, own)).toContainEqual({ from: "tribunal constitucional", to: "TC", count: 2 });
    expect(abbreviate(text, undefined, own)).toBe("El TC y el TC.");
  });

  it("lets the user's abbreviation win over the built-in one for the same word", () => {
    expect(abbreviate("porque sí", undefined, [{ from: "porque", to: "pq" }])).toBe("pq sí");
  });

  it("treats symbols in the user's word literally", () => {
    const pairs = [{ from: "c++", to: "cpp" }];
    expect(abbreviate("uso c++ y cxx", "c++", pairs)).toBe("uso cpp y cxx");
    expect(abbreviate("el ácido-base", undefined, [{ from: "ácido-base", to: "ác-b" }])).toBe("el ác-b");
  });

  it("rejects empty or unchanged pairs and replaces a repeated word", () => {
    expect(normalizePair("  ", "x")).toBeNull();
    expect(normalizePair("Ley", "ley")).toBeNull();
    const first = normalizePair(" Código  Civil ", "CC");
    expect(first).toEqual({ from: "código civil", to: "CC" });
    expect(upsertPair([{ from: "código civil", to: "CC" }], { from: "código civil", to: "C.C." })).toEqual([
      { from: "código civil", to: "C.C." },
    ]);
  });
});
