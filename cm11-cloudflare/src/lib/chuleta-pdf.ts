// Browser-side helpers: Helvetica metrics and the filled A4 PDF. pdf-lib loads on demand.
import { PAGE, TILE, copyOffsets, placeLine, type Box, type Copies, type Line } from "./chuleta-layout";

// Character widths for a 1 pt font; multiply by the font size.
export type Metrics = { em: (ch: string, bold: boolean) => number; supports: (ch: string) => boolean };
export type SheetOptions = { box: Box; copies: Copies };

export async function loadMetrics(): Promise<Metrics> {
  const { PDFDocument, StandardFonts } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const fonts = [
    doc.embedStandardFont(StandardFonts.Helvetica),
    doc.embedStandardFont(StandardFonts.HelveticaBold),
  ] as const;
  const supported = new Set(fonts[0].getCharacterSet());
  const cache = new Map<string, number>();
  return {
    supports: (ch) => supported.has(ch.codePointAt(0) ?? -1),
    em: (ch, bold) => {
      const key = (bold ? "b" : "r") + ch;
      const known = cache.get(key);
      if (known !== undefined) return known;
      const w = supported.has(ch.codePointAt(0) ?? -1) ? fonts[bold ? 1 : 0].widthOfTextAtSize(ch, 1) : 0;
      cache.set(key, w);
      return w;
    },
  };
}

// Builds a brand-new A4 PDF from the sheet image plus the text. Editing the uploaded
// template with pdf-lib produced a file Acrobat could not open (its catalog is object "1 1 R").
export async function createSheetPdf(
  sheetPng: ArrayBuffer | Uint8Array,
  lines: Line[],
  { box, copies }: SheetOptions,
): Promise<Uint8Array> {
  const lib = await import("pdf-lib");
  const { PDFDocument, StandardFonts, rgb, setCharacterSpacing } = lib;
  const doc = await PDFDocument.create();
  doc.setTitle("Chuleta típex líquido");
  const page = doc.addPage([PAGE.width, PAGE.height]);
  const image = await doc.embedPng(sheetPng);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (const { ox, oy } of copyOffsets(copies)) {
    page.pushOperators(lib.pushGraphicsState());
    if (copies > 1) {
      // Show only the label of the template, moved to this copy's place.
      page.pushOperators(
        lib.rectangle(TILE.x + ox, PAGE.height - (TILE.y + oy) - TILE.height, TILE.width, TILE.height),
        lib.clip(),
        lib.endPath(),
      );
    }
    page.drawImage(image, { x: ox, y: -oy, width: PAGE.width, height: PAGE.height });
    lines.forEach((line, i) => {
      const placed = placeLine(line, box);
      page.pushOperators(setCharacterSpacing(placed.spacing));
      for (const run of placed.runs) {
        page.drawText(run.text, {
          x: run.x + ox,
          y: box.firstBaseline - i * box.lineHeight - oy,
          size: box.fontSize,
          font: run.bold ? bold : regular,
          color: rgb(0, 0, 0),
        });
      }
    });
    page.pushOperators(lib.popGraphicsState());
  }
  return doc.save({ useObjectStreams: false });
}

export async function buildChuletaPdf(sheetImageUrl: string, lines: Line[], options: SheetOptions): Promise<Blob> {
  const res = await fetch(sheetImageUrl, { credentials: "same-origin" });
  if (!res.ok) throw new Error(`sheet image ${res.status}`);
  const bytes = await createSheetPdf(await res.arrayBuffer(), lines, options);
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

// Call synchronously from a click: phones get the share sheet, the rest a download.
export async function deliverFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  const touch = matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }
  downloadBlob(blob, filename);
}
