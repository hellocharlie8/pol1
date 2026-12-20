// Common Spanish note-taking abbreviations, suggested to save room on the chuleta.
// Order matters: phrases and longer words go before the words they contain.
const PAIRS: [string, string][] = [
  ["antes de cristo", "a.C."],
  ["después de cristo", "d.C."],
  ["por ejemplo", "p.ej."],
  ["por ciento", "%"],
  ["más o menos", "±"],
  ["mayor que", ">"],
  ["menor que", "<"],
  ["igual a", "="],
  ["aproximadamente", "aprox."],
  ["etcétera", "etc."],
  ["porque", "xq"],
  ["también", "tb"],
  ["para", "xa"],
  ["por", "x"],
  ["que", "q"],
  ["más", "+"],
  ["con", "c/"],
  ["sin", "s/"],
  ["cuando", "cdo"],
  ["donde", "dnd"],
  ["entonces", "entcs"],
  ["siempre", "spre"],
  ["aunque", "aunq"],
  ["siglos", "ss."],
  ["siglo", "s."],
  ["ejemplo", "ej."],
  ["número", "nº"],
  ["página", "pág."],
  ["capítulo", "cap."],
  ["artículo", "art."],
  ["siguiente", "sig."],
  ["primero", "1º"],
  ["primera", "1ª"],
  ["segundo", "2º"],
  ["segunda", "2ª"],
  ["tercero", "3º"],
  ["tercera", "3ª"],
  ["kilómetros", "km"],
  ["kilómetro", "km"],
  ["kilogramos", "kg"],
  ["kilogramo", "kg"],
  ["centímetros", "cm"],
  ["milímetros", "mm"],
  ["metros", "m"],
  ["litros", "l"],
  ["gramos", "g"],
  ["segundos", "s"],
  ["minutos", "min"],
  ["horas", "h"],
  ["habitantes", "hab."],
  ["población", "pobl."],
  ["gobierno", "gob."],
  ["general", "gral."],
  ["máximo", "máx."],
  ["mínimo", "mín."],
  ["temperatura", "temp."],
  ["velocidad", "vel."],
  ["principal", "ppal."],
  ["importante", "imp."],
  ["historia", "hª"],
  ["teoría", "tª"],
  ["características", "caract."],
  ["característica", "caract."],
  ["consecuencias", "consec."],
  ["consecuencia", "consec."],
  ["definición", "def."],
  ["información", "info"],
  ["administración", "admón."],
  ["departamento", "dpto."],
  ["documento", "doc."],
  ["derecho", "dcho."],
  ["ecuación", "ec."],
  ["fórmula", "fórm."],
  ["internacional", "internac."],
  ["nacional", "nac."],
  ["desarrollo", "des."],
  ["sociedad", "soc."],
];

type Rule = { from: string; to: string; apply: (text: string) => { text: string; count: number } };

const EDGE = "[^\\p{L}\\p{N}]";
const isUpper = (ch: string) => ch !== ch.toLowerCase();
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

function wordRule(from: string, to: string): Rule {
  const re = new RegExp(`(^|${EDGE})(${escapeRegExp(from).replace(/ /g, "\\s+")})(?=$|${EDGE})`, "giu");
  return {
    from,
    to,
    apply: (text) => {
      let count = 0;
      const out = text.replace(re, (_m, pre: string, word: string) => {
        count++;
        const capital = isUpper(word.charAt(0)) && /^\p{Ll}/u.test(to);
        return pre + (capital ? to.charAt(0).toUpperCase() + to.slice(1) : to);
      });
      return { text: out, count };
    },
  };
}

const MENTE: Rule = {
  from: "…mente",
  to: "…mte",
  apply: (text) => {
    let count = 0;
    const out = text.replace(new RegExp(`(\\p{L}{4,})mente(?=$|${EDGE})`, "gu"), (_m, stem: string) => {
      count++;
      return `${stem}mte`;
    });
    return { text: out, count };
  },
};

const RULES: Rule[] = [...PAIRS.map(([from, to]) => wordRule(from, to)), MENTE];

// An abbreviation the user adds for their own subject.
export type CustomPair = { from: string; to: string };
export const MAX_CUSTOM_PAIRS = 60;

// Tidies what the user typed; null when it is not a usable abbreviation.
export function normalizePair(from: string, to: string): CustomPair | null {
  const f = from.replace(/\s+/g, " ").trim().toLowerCase();
  const t = to.replace(/\s+/g, " ").trim();
  if (f === "" || t === "" || f === t.toLowerCase()) return null;
  if (f.length > 60 || t.length > 30) return null;
  return { from: f, to: t };
}

// Adds a pair, replacing an earlier one for the same word.
export function upsertPair(list: CustomPair[], pair: CustomPair): CustomPair[] {
  return [...list.filter((p) => p.from !== pair.from), pair].slice(-MAX_CUSTOM_PAIRS);
}

// The user's own abbreviations go first and win over the built-in one for the same word;
// longer expressions go before the words they contain.
function rulesFor(custom: CustomPair[]): Rule[] {
  if (custom.length === 0) return RULES;
  const own = [...custom].sort((a, b) => b.from.length - a.from.length);
  const taken = new Set(own.map((p) => p.from));
  return [...own.map((p) => wordRule(p.from, p.to)), ...RULES.filter((r) => !taken.has(r.from))];
}

export type Suggestion = { from: string; to: string; count: number };

// The abbreviations that apply to this text, with how many times each one appears.
export function suggestAbbreviations(text: string, custom: CustomPair[] = []): Suggestion[] {
  const out: Suggestion[] = [];
  let working = text;
  for (const rule of rulesFor(custom)) {
    const res = rule.apply(working);
    if (res.count > 0) out.push({ from: rule.from, to: rule.to, count: res.count });
    working = res.text;
  }
  return out;
}

// Applies one abbreviation (by its `from`), or all of them when none is named.
export function abbreviate(text: string, from?: string, custom: CustomPair[] = []): string {
  let working = text;
  for (const rule of rulesFor(custom)) {
    if (from === undefined || rule.from === from) working = rule.apply(working).text;
  }
  return working;
}
