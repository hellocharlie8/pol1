import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Bold,
  ChevronDown,
  Download,
  Eye,
  FilePlus2,
  Loader2,
  Plus,
  Printer,
  Save,
  Settings2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  abbreviate,
  normalizePair,
  suggestAbbreviations,
  upsertPair,
  type CustomPair,
} from "@/lib/chuleta-abbrev";
import {
  BOXES,
  COPY_OPTIONS,
  MAX_COPIES,
  PAGE,
  TILE,
  clampCopies,
  copyOffsets,
  layoutChuleta,
  placeLine,
  remainingMessage,
  withLastLine,
  type Box,
  type Copies,
  type FontSize,
  type Line,
  type Offset,
} from "@/lib/chuleta-layout";
import {
  MAX_NAME,
  findChuleta,
  hasUnsavedText,
  parseDraft,
  parseSaved,
  removeChuleta,
  saveChuleta,
  type Draft,
  type SavedChuleta,
} from "@/lib/chuleta-store";
import { buildChuletaPdf, deliverFile, loadMetrics, type Metrics } from "@/lib/chuleta-pdf";

type Props = { fondoUrl: string };
type Sheet = { lines: Line[]; box: Box; copies: Copies; pdf: Blob | "building" | "failed" };

type SheetView = Pick<Sheet, "lines" | "box" | "copies">;

// The user's own abbreviations stay in this browser; the site has no accounts.
const CUSTOM_KEY = "cm11-abreviaturas";
// The draft and the named chuletas stay in this browser too.
const DRAFT_KEY = "cm11-borrador";
const SAVED_KEY = "cm11-chuletas";

function readJson(key: string): unknown {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage: everything still works until the page is closed.
  }
}

function readCustomPairs(): CustomPair[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(CUSTOM_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    let list: CustomPair[] = [];
    for (const item of raw as unknown[]) {
      if (typeof item !== "object" || item === null) continue;
      const { from, to } = item as { from?: unknown; to?: unknown };
      if (typeof from !== "string" || typeof to !== "string") continue;
      const pair = normalizePair(from, to);
      if (pair) list = upsertPair(list, pair);
    }
    return list;
  } catch {
    return [];
  }
}

const pill =
  "rounded-full border border-border px-4 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground";

function LabelText({ lines, box, ox, oy }: { lines: Line[]; box: Box } & Offset) {
  return (
    <>
      {lines.map((line, i) => (
        <text
          key={i}
          y={PAGE.height - (box.firstBaseline - i * box.lineHeight) + oy}
          fontSize={box.fontSize}
          fontFamily="Helvetica, Arial, 'Liberation Sans', sans-serif"
          fill="black"
          xmlSpace="preserve"
        >
          {placeLine(line, box).runs.map((run, j) => (
            <tspan
              key={j}
              x={run.x + ox}
              textLength={run.length}
              lengthAdjust="spacing"
              fontWeight={run.bold ? 700 : 400}
            >
              {run.text}
            </tspan>
          ))}
        </text>
      ))}
    </>
  );
}

function SheetSvg({
  sheet,
  fondoUrl,
  viewBox,
  title,
}: {
  sheet: SheetView;
  fondoUrl: string;
  viewBox: string;
  title: string;
}) {
  const image = (
    <image
      href={fondoUrl}
      x={0}
      y={0}
      width={PAGE.width}
      height={PAGE.height}
      preserveAspectRatio="none"
    />
  );
  return (
    <svg viewBox={viewBox} role="img" aria-label={title} className="block h-auto w-full bg-white">
      {sheet.copies === 1 ? (
        <>
          {image}
          <LabelText lines={sheet.lines} box={sheet.box} ox={0} oy={0} />
        </>
      ) : (
        copyOffsets(sheet.copies).map(({ ox, oy }, i) => (
          <svg
            key={i}
            data-testid="copia"
            x={TILE.x + ox}
            y={TILE.y + oy}
            width={TILE.width}
            height={TILE.height}
            viewBox={`${TILE.x} ${TILE.y} ${TILE.width} ${TILE.height}`}
          >
            {image}
            <LabelText lines={sheet.lines} box={sheet.box} ox={0} oy={0} />
          </svg>
        ))
      )}
    </svg>
  );
}

// Only this sheet reaches the printer: one A4 page, no margins, so the label keeps its real size.
const PRINT_CSS = `
.hoja-impresion { display: none; }
@media print {
  @page { size: A4 portrait; margin: 0; }
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
  body > *:not(.hoja-impresion) { display: none !important; }
  .hoja-impresion { display: block; width: 210mm; height: 297mm; overflow: hidden; print-color-adjust: exact; }
  .hoja-impresion > svg { width: 210mm; height: 297mm; }
}`;

function PrintSheet({ sheet, fondoUrl }: { sheet: Sheet; fondoUrl: string }) {
  return createPortal(
    <div className="hoja-impresion" data-testid="hoja-impresion">
      <style>{PRINT_CSS}</style>
      <SheetSvg
        sheet={sheet}
        fondoUrl={fondoUrl}
        viewBox={`0 0 ${PAGE.width} ${PAGE.height}`}
        title="Hoja A4 para imprimir"
      />
    </div>,
    document.body,
  );
}

export function ChuletaEditor({ fondoUrl }: Props) {
  const fieldId = useId();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [fontSize, setFontSize] = useState<FontSize>("normal");
  const [copyChoice, setCopyChoice] = useState("1");
  const [customCopies, setCustomCopies] = useState("5");
  const [lastLine, setLastLine] = useState(false);
  const copies: Copies = clampCopies(Number(copyChoice === "custom" ? customCopies : copyChoice));
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);

  useEffect(() => {
    let alive = true;
    void loadMetrics().then((m) => {
      if (alive) setMetrics(m);
    });
    return () => {
      alive = false;
    };
  }, []);

  const box = useMemo(
    () => (lastLine ? withLastLine(BOXES[fontSize]) : BOXES[fontSize]),
    [fontSize, lastLine],
  );
  const layout = useMemo(
    () =>
      metrics
        ? layoutChuleta(
            text,
            (ch, bold) => metrics.em(ch, bold) * box.fontSize,
            box,
            metrics.supports,
          )
        : null,
    [text, metrics, box],
  );
  const [custom, setCustom] = useState<CustomPair[]>([]);
  const [newFrom, setNewFrom] = useState("");
  const [newTo, setNewTo] = useState("");
  const [pairError, setPairError] = useState(false);

  const [saved, setSaved] = useState<SavedChuleta[]>([]);
  const [name, setName] = useState("");
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [restored, setRestored] = useState(false);

  // Browser storage is read after the first render, so server and browser draw the same page.
  useEffect(() => {
    setCustom(readCustomPairs());
    setSaved(parseSaved(readJson(SAVED_KEY)));
    const stored = readJson(DRAFT_KEY);
    const draft = parseDraft(stored);
    if (draft) {
      applyDraft(draft);
      const storedName = (stored as { name?: unknown }).name;
      if (typeof storedName === "string") setName(storedName.slice(0, MAX_NAME));
    }
    setRestored(true);
  }, []);

  const draft = useMemo<Draft>(
    () => ({ text, fontSize, lastLine, copies }),
    [text, fontSize, lastLine, copies],
  );

  // Autosave: every change to the text or its settings is kept as the draft.
  useEffect(() => {
    if (restored) writeJson(DRAFT_KEY, { ...draft, name });
  }, [restored, draft, name]);

  function applyDraft(d: Draft) {
    setText(d.text);
    setFontSize(d.fontSize);
    setLastLine(d.lastLine);
    const preset = COPY_OPTIONS.some((n) => n === d.copies);
    setCopyChoice(preset ? String(d.copies) : "custom");
    if (!preset) setCustomCopies(String(d.copies));
  }

  function storeSaved(next: SavedChuleta[]) {
    setSaved(next);
    writeJson(SAVED_KEY, next);
  }

  function saveCurrent() {
    const next = saveChuleta(saved, name, draft);
    if (!next) {
      setNotice({
        text: text.trim()
          ? "Ponle un nombre a la chuleta para guardarla."
          : "Escribe algo en la chuleta antes de guardarla.",
        error: true,
      });
      return;
    }
    const stored = findChuleta(next, name);
    storeSaved(next);
    if (stored) setName(stored.name);
    setNotice({ text: `Guardada «${stored?.name ?? name}».`, error: false });
  }

  const canDiscard = () =>
    !hasUnsavedText(saved, draft) ||
    window.confirm("El texto que tienes escrito no está guardado y se perderá. ¿Continuar?");

  function openSaved(c: SavedChuleta) {
    if (!canDiscard()) return;
    applyDraft(c);
    setName(c.name);
    setSheet(null);
    setNotice({ text: `Abierta «${c.name}».`, error: false });
  }

  function startNew() {
    if (!canDiscard()) return;
    setText("");
    setName("");
    setSheet(null);
    setNotice(null);
    fieldRef.current?.focus();
  }

  const current = findChuleta(saved, name);

  function saveCustom(next: CustomPair[]) {
    setCustom(next);
    try {
      window.localStorage.setItem(CUSTOM_KEY, JSON.stringify(next));
    } catch {
      // Private mode or full storage: the list still works until the page is closed.
    }
  }

  function addPair() {
    const pair = normalizePair(newFrom, newTo);
    setPairError(!pair);
    if (!pair) return;
    saveCustom(upsertPair(custom, pair));
    setNewFrom("");
    setNewTo("");
  }

  const suggestions = useMemo(() => suggestAbbreviations(text, custom), [text, custom]);
  const preview = useMemo<SheetView | null>(
    () => (layout ? { lines: layout.lines, box, copies: 1 } : null),
    [layout, box],
  );
  const used = layout ? Math.round((1 - layout.freeRatio) * 100) : 0;
  const over = (layout?.overflowWords ?? 0) > 0;

  function show() {
    if (!layout) return;
    const lines = layout.lines;
    setSheet({ lines, box, copies, pdf: "building" });
    buildChuletaPdf(fondoUrl, lines, { box, copies }).then(
      (pdf) => setSheet((s) => (s && s.lines === lines ? { ...s, pdf } : s)),
      () => setSheet((s) => (s && s.lines === lines ? { ...s, pdf: "failed" } : s)),
    );
  }

  // Wraps the selected text in ** **, or opens an empty pair at the cursor.
  function makeBold() {
    const field = fieldRef.current;
    const start = field?.selectionStart ?? text.length;
    const end = field?.selectionEnd ?? text.length;
    setText(`${text.slice(0, start)}**${text.slice(start, end)}**${text.slice(end)}`);
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + 2, end + 2);
    });
  }

  const first = sheet ? copyOffsets(sheet.copies)[0] : undefined;

  return (
    <section className="glass-card p-5 sm:p-7">
      <h2 className="font-display text-2xl font-bold">Escribe tu chuleta</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Pon el texto que quieras. Se reparte hasta el final de cada línea y, si una palabra no cabe
        entera, se corta con un guion.
      </p>

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <Label htmlFor={fieldId} className="block">
            Texto de la chuleta
          </Label>
          <Textarea
            id={fieldId}
            ref={fieldRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            placeholder="Escribe o pega aquí tu texto…"
            className="mt-2 rounded-2xl bg-card/60"
          />

          <div className="mt-3" aria-live="polite">
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={over ? "h-full bg-destructive" : "h-full bg-primary"}
                style={{ width: `${over ? 100 : used}%` }}
              />
            </div>
            <p
              data-testid="espacio"
              className={`mt-2 text-sm font-medium ${over ? "text-destructive" : "text-foreground"}`}
            >
              {layout ? remainingMessage(layout) : "Calculando el espacio…"}
            </p>
          </div>
        </div>
        <figure className="min-w-0" data-testid="vista-previa">
          <p className="text-sm font-medium">Vista previa</p>
          <div className="mt-2 aspect-[151/131] overflow-hidden rounded-2xl border border-border bg-white">
            {preview && (
              <SheetSvg
                sheet={preview}
                fondoUrl={fondoUrl}
                viewBox="206 225 151 131"
                title="Vista previa de tu chuleta"
              />
            )}
          </div>
          <figcaption className="mt-2 text-sm text-muted-foreground">
            Así queda tu chuleta, ampliada. Se actualiza mientras escribes.
          </figcaption>
        </figure>
      </div>

      <div className="mt-5 rounded-2xl border border-border p-4" data-testid="guardadas">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <p className="font-semibold">Tus chuletas guardadas</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Lo que escribes se guarda solo en este navegador como borrador: si cierras o recargas
              la página, sigue aquí. Ponle un nombre para guardarlo aparte y volver a él cuando
              quieras.
            </p>
          </div>
          <Button variant="outline" size="sm" className="shrink-0 rounded-full" onClick={startNew}>
            <FilePlus2 />
            Nueva
          </Button>
        </div>
        <form
          className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            saveCurrent();
          }}
        >
          <div className="min-w-0">
            <Label htmlFor={`${fieldId}-nombre`}>Nombre de la chuleta</Label>
            <Input
              id={`${fieldId}-nombre`}
              value={name}
              maxLength={MAX_NAME}
              onChange={(e) => setName(e.target.value)}
              placeholder="Historia Tema 3"
              className="mt-2 rounded-full bg-card/60"
            />
          </div>
          <Button type="submit" className="rounded-full font-semibold">
            <Save />
            {current ? "Guardar cambios" : "Guardar"}
          </Button>
        </form>
        <p
          aria-live="polite"
          className={`mt-2 min-h-5 text-sm ${notice?.error ? "text-destructive" : "text-muted-foreground"}`}
        >
          {notice?.text}
        </p>
        {saved.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-2" aria-label="Chuletas guardadas">
            {saved.map((c) => {
              const active = current?.name === c.name;
              return (
                <li
                  key={c.name}
                  className={`inline-flex max-w-full items-center gap-1 rounded-full border py-1 pl-1 pr-1 text-sm ${
                    active ? "border-primary bg-primary/10" : "border-border"
                  }`}
                >
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 min-w-0 rounded-full px-3"
                    aria-label={`Abrir ${c.name}`}
                    aria-current={active ? "true" : undefined}
                    onClick={() => openSaved(c)}
                  >
                    <span className="truncate">{c.name}</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-6 shrink-0 rounded-full"
                    aria-label={`Borrar ${c.name}`}
                    onClick={() => {
                      if (!window.confirm(`¿Borrar la chuleta «${c.name}»?`)) return;
                      storeSaved(removeChuleta(saved, c.name));
                      setNotice({ text: `Borrada «${c.name}».`, error: false });
                    }}
                  >
                    <X />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Collapsible className="mt-5 rounded-2xl border border-border">
        <CollapsibleTrigger className="group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left">
          <Settings2 className="size-4 text-primary" />
          <span className="min-w-0 font-semibold">
            Ajustes de la chuleta{" "}
            <span className="font-normal text-muted-foreground">(opcional)</span>
          </span>
          <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-6 border-t border-border px-4 py-5">
          <div>
            <p id={`${fieldId}-copias`} className="text-sm font-semibold">
              Copias por hoja
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Con varias copias la hoja lleva solo las chuletas, cada una con su línea de corte.
            </p>
            <ToggleGroup
              type="single"
              aria-labelledby={`${fieldId}-copias`}
              value={copyChoice}
              onValueChange={(v) => {
                if (v) setCopyChoice(v);
              }}
              className="mt-3 flex-wrap justify-start gap-2"
            >
              {COPY_OPTIONS.map((n) => (
                <ToggleGroupItem key={n} value={String(n)} className={pill}>
                  {n === 1 ? "1 copia" : `${n} copias`}
                </ToggleGroupItem>
              ))}
              <ToggleGroupItem value="custom" className={pill}>
                Personalizado
              </ToggleGroupItem>
            </ToggleGroup>
            {copyChoice === "custom" && (
              <div className="mt-3">
                <Label htmlFor={`${fieldId}-num-copias`}>
                  Número de copias (de 1 a {MAX_COPIES})
                </Label>
                <Input
                  id={`${fieldId}-num-copias`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_COPIES}
                  step={1}
                  value={customCopies}
                  onChange={(e) => setCustomCopies(e.target.value)}
                  onBlur={() => setCustomCopies(String(copies))}
                  className="mt-2 w-28 rounded-full bg-card/60"
                />
                <p className="mt-2 text-sm text-muted-foreground">
                  Saldrán {copies} {copies === 1 ? "copia" : "copias"} en la hoja.
                </p>
              </div>
            )}
          </div>

          <div>
            <p id={`${fieldId}-letra`} className="text-sm font-semibold">
              Tamaño de letra
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              La ultracompacta es más pequeña y deja escribir bastante más.
            </p>
            <ToggleGroup
              type="single"
              aria-labelledby={`${fieldId}-letra`}
              value={fontSize}
              onValueChange={(v) => {
                if (v === "normal" || v === "compacta") setFontSize(v);
              }}
              className="mt-3 flex-wrap justify-start gap-2"
            >
              <ToggleGroupItem value="normal" className={pill}>
                Normal
              </ToggleGroupItem>
              <ToggleGroupItem value="compacta" className={pill}>
                Ultracompacta
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          <div>
            <p id={`${fieldId}-ultima`} className="text-sm font-semibold">
              Usar la última línea
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Normalmente la última línea de la chuleta se deja libre. Si la usas podrás escribir un
              poco más, pero no es recomendable: el texto queda muy pegado al borde.
            </p>
            <ToggleGroup
              type="single"
              aria-labelledby={`${fieldId}-ultima`}
              value={lastLine ? "si" : "no"}
              onValueChange={(v) => {
                if (v) setLastLine(v === "si");
              }}
              className="mt-3 flex-wrap justify-start gap-2"
            >
              <ToggleGroupItem value="no" className={pill}>
                No (recomendado)
              </ToggleGroupItem>
              <ToggleGroupItem value="si" className={pill}>
                Sí, usarla
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          <div>
            <p className="text-sm font-semibold">Negrita</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Selecciona una palabra o una fórmula en el texto y pulsa el botón, o escríbela entre
              dos asteriscos: **así**.
            </p>
            <Button variant="outline" className="mt-3 rounded-full" onClick={makeBold}>
              <Bold />
              Poner en negrita
            </Button>
          </div>

          <div>
            <p className="text-sm font-semibold">Abreviaturas</p>
            {suggestions.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">
                Cuando tu texto tenga palabras que se puedan abreviar (porque, también, siglo…), te
                las sugerimos aquí.
              </p>
            ) : (
              <>
                <p className="mt-1 text-sm text-muted-foreground">
                  Pulsa una para cambiarla en todo el texto y ganar espacio.
                </p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <li key={s.from}>
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-full"
                        onClick={() => setText(abbreviate(text, s.from, custom))}
                      >
                        {s.from} → {s.to}
                        {s.count > 1 && <span className="text-muted-foreground">×{s.count}</span>}
                      </Button>
                    </li>
                  ))}
                </ul>
                <Button
                  size="sm"
                  className="mt-3 rounded-full"
                  onClick={() => setText(abbreviate(text, undefined, custom))}
                >
                  Abreviar todo
                </Button>
              </>
            )}

            <div className="mt-5 rounded-2xl border border-border p-4">
              <p className="text-sm font-semibold">Tus abreviaturas</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Añade las de tu asignatura (leyes, medicina, fórmulas…). Se guardan en este
                navegador y tienen prioridad sobre las nuestras.
              </p>
              <form
                className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  addPair();
                }}
              >
                <div className="min-w-0">
                  <Label htmlFor={`${fieldId}-abr-de`}>Palabra o expresión</Label>
                  <Input
                    id={`${fieldId}-abr-de`}
                    value={newFrom}
                    maxLength={60}
                    onChange={(e) => setNewFrom(e.target.value)}
                    placeholder="Tribunal Constitucional"
                    className="mt-2 rounded-full bg-card/60"
                  />
                </div>
                <div className="min-w-0">
                  <Label htmlFor={`${fieldId}-abr-a`}>Abreviatura</Label>
                  <Input
                    id={`${fieldId}-abr-a`}
                    value={newTo}
                    maxLength={30}
                    onChange={(e) => setNewTo(e.target.value)}
                    placeholder="TC"
                    className="mt-2 rounded-full bg-card/60"
                  />
                </div>
                <Button type="submit" variant="outline" className="rounded-full">
                  <Plus />
                  Añadir
                </Button>
              </form>
              {pairError && (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  Escribe la palabra y una abreviatura distinta de ella.
                </p>
              )}
              {custom.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-2" aria-label="Tus abreviaturas guardadas">
                  {custom.map((p) => (
                    <li
                      key={p.from}
                      className="inline-flex items-center gap-1 rounded-full border border-border py-1 pl-3 pr-1 text-sm"
                    >
                      <span className="min-w-0 break-words">
                        {p.from} → {p.to}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 shrink-0 rounded-full"
                        aria-label={`Quitar ${p.from}`}
                        onClick={() => saveCustom(custom.filter((c) => c.from !== p.from))}
                      >
                        <X />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>

      <Button
        size="lg"
        className="mt-5 rounded-full font-semibold"
        onClick={show}
        disabled={!layout || layout.empty}
      >
        <Eye />
        Ver hoja A4
      </Button>

      {sheet && first && (
        <div className="mt-8 animate-in fade-in duration-300">
          <PrintSheet sheet={sheet} fondoUrl={fondoUrl} />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="min-w-0 font-display text-xl font-bold">Tu hoja A4</h3>
            <div className="flex flex-wrap gap-2">
              <Button className="rounded-full font-semibold" onClick={() => window.print()}>
                <Printer />
                Imprimir
              </Button>
              <Button
                variant="outline"
                className="rounded-full"
                disabled={!(sheet.pdf instanceof Blob)}
                onClick={() => {
                  if (sheet.pdf instanceof Blob)
                    void deliverFile(sheet.pdf, "mi-chuleta-tipex.pdf");
                }}
              >
                {sheet.pdf === "building" ? <Loader2 className="animate-spin" /> : <Download />}
                Descargar PDF
              </Button>
            </div>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            «Imprimir» abre el diálogo de tu navegador con la hoja ya en A4. Deja la escala al 100 %
            y los márgenes en «Ninguno».
          </p>
          {sheet.pdf === "failed" && (
            <p className="mt-2 text-sm text-destructive">
              No se ha podido preparar el PDF. Pulsa otra vez «Ver hoja A4».
            </p>
          )}
          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <figure>
              <div className="overflow-hidden rounded-2xl border border-border">
                <SheetSvg
                  sheet={sheet}
                  fondoUrl={fondoUrl}
                  viewBox={`0 0 ${PAGE.width} ${PAGE.height}`}
                  title="Hoja A4 con tu chuleta"
                />
              </div>
              <figcaption className="mt-2 text-sm text-muted-foreground">
                {sheet.copies === 1 ? "Hoja completa" : `Hoja completa con ${sheet.copies} copias`}
              </figcaption>
            </figure>
            <figure>
              <div className="overflow-hidden rounded-2xl border border-border">
                <SheetSvg
                  sheet={sheet}
                  fondoUrl={fondoUrl}
                  viewBox={`${206 + first.ox} ${225 + first.oy} 151 131`}
                  title="Tu chuleta ampliada"
                />
              </div>
              <figcaption className="mt-2 text-sm text-muted-foreground">
                Chuleta ampliada. Imprime al 100 % y sin márgenes.
              </figcaption>
            </figure>
          </div>
        </div>
      )}
    </section>
  );
}
