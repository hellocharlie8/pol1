import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/chuleta-fondo")({
  server: {
    handlers: {
      GET: async () => {
        const { isUnlocked, chuletaFondoBytes } = await import("@/lib/gate.server");
        if (!(await isUnlocked())) {
          return new Response("No autorizado", { status: 401 });
        }
        return new Response(chuletaFondoBytes(), {
          headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600" },
        });
      },
    },
  },
});
