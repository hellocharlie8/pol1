import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/chuleta-pdf")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { isUnlocked, chuletaPdfBytes, CHULETA_PDF_FILENAME } =
          await import("@/lib/gate.server");
        if (!(await isUnlocked())) {
          return new Response("No autorizado", { status: 401 });
        }
        const url = new URL(request.url);
        const disposition = url.searchParams.get("descargar") ? "attachment" : "inline";
        return new Response(chuletaPdfBytes(), {
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `${disposition}; filename="${CHULETA_PDF_FILENAME}"`,
            "Cache-Control": "private, no-store",
          },
        });
      },
    },
  },
});
