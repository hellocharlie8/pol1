import { createServerFn } from "@tanstack/react-start";
import { redirect } from "@tanstack/react-router";
import { z } from "zod";
import { SECTIONS, getEnvVar, getGateSession, isUnlocked, passwordMatches } from "./gate.server";

async function requireUnlocked() {
  if (!(await isUnlocked())) throw redirect({ to: "/entrar" });
}

export const unlockSite = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ password: z.string().max(200) }).parse(d))
  .handler(async ({ data }) => {
    const expected = getEnvVar("SITE_PASSWORD");
    if (!expected) throw new Error("SITE_PASSWORD is not set");
    if (!passwordMatches(data.password, expected)) return { ok: false as const };
    const session = await getGateSession();
    await session.update({ unlocked: true });
    return { ok: true as const };
  });

export const lockSite = createServerFn({ method: "POST" }).handler(async () => {
  const session = await getGateSession();
  await session.clear();
  return { ok: true as const };
});

export const getAccessStatus = createServerFn({ method: "GET" }).handler(async () => {
  return { unlocked: await isUnlocked() };
});

export const getSections = createServerFn({ method: "GET" }).handler(async () => {
  await requireUnlocked();
  return { sections: SECTIONS };
});

export const getChuletaTipex = createServerFn({ method: "GET" }).handler(async () => {
  await requireUnlocked();
  return {
    title: "Chuleta típex líquido",
    intro:
      "Escribe tu texto y te enseñamos la hoja A4 lista para imprimir. También tienes la plantilla en PDF editable.",
    steps: [
      "Abre el PDF con Acrobat Reader o con el visor de tu navegador.",
      "Haz clic en el centro de la chuleta y empieza a escribir. Usa el zoom: el texto queda muy pequeño.",
      "Imprime la hoja al 100 % y sin márgenes en los ajustes de la impresora.",
      "Comprueba que la etiqueta mide 5 × 4,3 cm. Si no coincide, vuelve a imprimir ajustando la escala.",
    ],
    pdfUrl: "/api/chuleta-pdf",
    fondoUrl: "/api/chuleta-fondo",
    downloadUrl: "/api/chuleta-pdf?descargar=1",
  };
});
