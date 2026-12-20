// Pure layout for the chuleta label: no DOM, no PDF library. Units are PDF points.
export const PAGE = { width: 595.276, height: 841.89 } as const;

export type Box = {
  x: number;
  width: number;
  firstBaseline: number;
  lineHeight: number;
  maxLines: number;
  fontSize: number;
};
export type FontSize = "normal" | "compacta";

// Writable area of the label in the template (PDF coordinates, origin bottom-left),
// one per letter size. Both fill the same rectangle.
export const BOXES: Record<FontSize, Box> = {
  normal: { x: 215.44, width: 133.6, firstBaseline: 561.2, lineHeight: 4.3, maxLines: 16, fontSize: 4 },
  compacta: { x: 215.44, width: 133.6, firstBaseline: 561.8, lineHeight: 3.44, maxLines: 20, fontSize: 3.2 },
};
export const BOX = BOXES.normal;

// The label leaves its last line free by default; this box also writes on it.
export function withLastLine(box: Box): Box {
  return { ...box, maxLines: box.maxLines + 1 };
}

// The label with its dashed cut border, as it sits on the template sheet (origin top-left).
export const TILE = { x: 209.5, y: 228.3, width: 144.5, height: 124.7 } as const;
export const COPY_OPTIONS = [1, 2, 3, 4] as const;
export const MAX_COPIES = 16;
export type Copies = number;

// Any typed amount becomes a whole number of copies between 1 and the maximum.
export function clampCopies(n: number): Copies {
  if (!Number.isFinite(n)) return 1;
  return Math.min(MAX_COPIES, Math.max(1, Math.round(n)));
}
export type Offset = { ox: number; oy: number };

// How far each copy of the label moves from its place on the template (origin top-left).
// One copy keeps the template sheet as it is; more are laid out in up to three centred columns.
export function copyOffsets(amount: Copies): Offset[] {
  const copies = clampCopies(amount);
  if (copies === 1) return [{ ox: 0, oy: 0 }];
  const cols = copies === 4 ? 2 : Math.min(copies, 3);
  const rows = Math.ceil(copies / cols);
  const gap = 14;
  const startX = (PAGE.width - cols * TILE.width - (cols - 1) * gap) / 2;
  const startY = (PAGE.height - rows * TILE.height - (rows - 1) * gap) / 2;
  const out: Offset[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (out.length === copies) break;
      out.push({
        ox: startX + c * (TILE.width + gap) - TILE.x,
        oy: startY + r * (TILE.height + gap) - TILE.y,
      });
    }
  }
  return out;
}

export type MeasureChar = (ch: string, bold: boolean) => number;
export type Run = { text: string; bold: boolean; width: number };
export type Line = { text: string; width: number; justify: boolean; runs: Run[] };
export type Remaining = {
  empty: boolean;
  freeRatio: number;
  wordsLeft: number;
  overflowWords: number;
};
export type ChuletaLayout = Remaining & { lines: Line[] };

const LETTER = /\p{L}/u;
const isLetter = (ch: string | undefined) => ch !== undefined && LETTER.test(ch);

export function cleanText(raw: string, supports?: (ch: string) => boolean): string {
  const chars = Array.from(raw.replace(/\s+/g, " "));
  return (supports ? chars.filter((ch) => supports(ch)) : chars).join("").replace(/ +/g, " ").trim();
}

// Text between ** and ** is bold; the asterisks themselves are not printed.
export function parseBold(text: string): { chars: string[]; bold: boolean[] } {
  const src = Array.from(text);
  const chars: string[] = [];
  const bold: boolean[] = [];
  let on = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i] ?? "";
    if (ch === "*" && src[i + 1] === "*") {
      on = !on;
      i++;
      continue;
    }
    if (ch === " " && (chars.length === 0 || chars.at(-1) === " ")) continue;
    chars.push(ch);
    bold.push(on);
  }
  while (chars.at(-1) === " ") {
    chars.pop();
    bold.pop();
  }
  return { chars, bold };
}

function toRuns(chars: string[], bold: boolean[], measure: MeasureChar): Run[] {
  const runs: Run[] = [];
  chars.forEach((ch, i) => {
    const b = bold[i] ?? false;
    const last = runs.at(-1);
    const w = measure(ch, b);
    if (last && last.bold === b) {
      last.text += ch;
      last.width += w;
    } else {
      runs.push({ text: ch, bold: b, width: w });
    }
  });
  return runs;
}

// Fills every line to the edge. A word cut by the edge is split with a hyphen,
// keeping at least two letters on each side.
export function breakLines(text: string, measure: MeasureChar, width: number): Line[] {
  const { chars, bold } = parseBold(text);
  const widths = chars.map((ch, k) => measure(ch, bold[k] ?? false));
  const hyphen = Math.max(measure("-", false), measure("-", true));
  const lines: Line[] = [];
  let i = 0;
  while (i < chars.length) {
    if (chars[i] === " ") {
      i++;
      continue;
    }
    let end = i;
    let used = 0;
    while (end < chars.length && used + (widths[end] ?? 0) <= width) {
      used += widths[end] ?? 0;
      end++;
    }
    if (end === i) end = i + 1;
    const last = end >= chars.length;
    let hyphenated = false;
    if (!last && isLetter(chars[end - 1]) && isLetter(chars[end])) {
      let wordStart = end;
      while (wordStart > i && chars[wordStart - 1] !== " ") wordStart--;
      let wordEnd = end;
      while (wordEnd < chars.length && chars[wordEnd] !== " ") wordEnd++;
      let cut = end;
      let cutUsed = used;
      while (cut > wordStart && (cutUsed + hyphen > width || wordEnd - cut < 2)) {
        cut--;
        cutUsed -= widths[cut] ?? 0;
      }
      if (cut - wordStart >= 2) {
        end = cut;
        hyphenated = true;
      } else if (wordStart > i) {
        end = wordStart;
      }
    }
    let bodyEnd = end;
    while (bodyEnd > i && chars[bodyEnd - 1] === " ") bodyEnd--;
    const lineChars = chars.slice(i, bodyEnd);
    const lineBold = bold.slice(i, bodyEnd);
    if (hyphenated) {
      lineChars.push("-");
      lineBold.push(lineBold.at(-1) ?? false);
    }
    const runs = toRuns(lineChars, lineBold, measure);
    lines.push({
      text: lineChars.join(""),
      width: runs.reduce((sum, run) => sum + run.width, 0),
      justify: !last,
      runs,
    });
    i = end;
  }
  return lines;
}

export type PlacedRun = { text: string; bold: boolean; x: number; length: number };

// Where each run of a line starts and how long it is once the line is stretched to the edge.
export function placeLine(line: Line, box: Pick<Box, "x" | "width">): { spacing: number; runs: PlacedRun[] } {
  const gaps = Array.from(line.text).length - 1;
  const spacing = line.justify && gaps > 0 ? (box.width - line.width) / gaps : 0;
  let x = box.x;
  const runs = line.runs.map((run) => {
    const n = Array.from(run.text).length;
    const placed = { text: run.text, bold: run.bold, x, length: run.width + spacing * (n - 1) };
    x += run.width + spacing * n;
    return placed;
  });
  return { spacing, runs };
}

const countWords = (text: string) => (text === "" ? 0 : text.split(" ").length);

export function layoutChuleta(
  raw: string,
  measure: MeasureChar,
  box: { width: number; maxLines: number } = BOX,
  supports?: (ch: string) => boolean,
): ChuletaLayout {
  const text = cleanText(raw, supports);
  const all = breakLines(text, measure, box.width);
  const lines = all.slice(0, box.maxLines);
  const overflowWords = countWords(
    all
      .slice(box.maxLines)
      .map((l) => l.text)
      .join(" "),
  );
  const lastLine = lines.at(-1);
  const free =
    all.length > box.maxLines
      ? 0
      : (box.maxLines - lines.length) * box.width + (lastLine ? box.width - lastLine.width : 0);
  const typicalWord = 4.6 * measure("e", false) + measure(" ", false);
  return {
    lines,
    empty: all.length === 0,
    freeRatio: free / (box.maxLines * box.width),
    wordsLeft: Math.floor(free / typicalWord),
    overflowWords,
  };
}

// What the user reads about the room left on the label.
export function remainingMessage(r: Remaining): string {
  if (r.overflowWords > 0) {
    return `No cabe todo: sobran unas ${r.overflowWords} palabras y no saldrán en la chuleta.`;
  }
  if (r.empty) return `Tienes toda la chuleta libre: caben unas ${r.wordsLeft} palabras.`;
  if (r.wordsLeft <= 0) return "La chuleta está llena.";
  if (r.wordsLeft <= 25) {
    return r.wordsLeft === 1 ? "Te queda 1 palabra." : `Te quedan unas ${r.wordsLeft} palabras.`;
  }
  const about = `(unas ${r.wordsLeft} palabras)`;
  if (r.freeRatio >= 0.875) return `Te queda casi toda la chuleta ${about}.`;
  if (r.freeRatio >= 0.625) return `Te quedan 3/4 de la chuleta ${about}.`;
  if (r.freeRatio >= 0.375) return `Te queda la mitad, 1/2 de la chuleta ${about}.`;
  return `Te queda 1/4 de la chuleta ${about}.`;
}
