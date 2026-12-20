import { useSession } from "@tanstack/react-start/server";
import { createHash, timingSafeEqual } from "node:crypto";
// Bundled into the server code only (never the public folder), so they stay behind the password.
import pdfData from "@/private/plantilla-chuleta-tipex.pdf?inline";
import fondoData from "@/private/plantilla-chuleta-fondo.png?inline";

export type GateSession = { unlocked?: boolean };

export function getEnvVar(name: string): string | undefined {
  const g = globalThis as Record<string, any>;
  return (
    process.env?.[name] ??
    g.__env__?.[name] ??
    g.process?.env?.[name] ??
    (import.meta.env as Record<string, string | undefined>)?.[name]
  );
}

// Built per call: env is injected per request. Secure cookie: sign-in only works over https (or localhost).
function sessionConfig() {
  const secret = getEnvVar("SESSION_SECRET") ?? "";
  return {
    password: secret,
    name: "cm11-acceso",
    maxAge: 60 * 60 * 24 * 7,
    cookie: { httpOnly: true, secure: true, sameSite: "none" as const, path: "/" },
  };
}

export function getGateSession() {
  return useSession<GateSession>(sessionConfig());
}

export async function isUnlocked(): Promise<boolean> {
  const session = await getGateSession();
  return session.data.unlocked === true;
}

// Hash both sides so the comparison is constant-time regardless of length.
export function passwordMatches(input: string, expected: string): boolean {
  const a = createHash("sha256").update(input, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

export type Section = {
  slug: "chuleta-tipex-liquido";
  title: string;
  summary: string;
};

export const SECTIONS: Section[] = [
  {
    slug: "chuleta-tipex-liquido",
    title: "Chuleta típex líquido",
    summary: "Escribe tu texto y obtén la hoja A4 con la etiqueta a tamaño exacto (5 × 4,3 cm).",
  },
];

export const CHULETA_PDF_FILENAME = "chuleta-tipex-liquido.pdf";

function decode(dataUrl: string): Uint8Array<ArrayBuffer> {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const buffer = Buffer.from(base64, "base64");
  const bytes = new Uint8Array(new ArrayBuffer(buffer.length));
  bytes.set(buffer);
  return bytes;
}

export function chuletaPdfBytes() {
  return decode(pdfData);
}

export function chuletaFondoBytes() {
  return decode(fondoData);
}
