import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { ArrowLeft, Download, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import { ChuletaEditor } from "@/components/ChuletaEditor";
import { getChuletaTipex } from "@/lib/gate.functions";

export const Route = createFileRoute("/chuleta-tipex-liquido")({
  loader: () => getChuletaTipex(),
  head: () => ({
    meta: [
      { title: "Chuleta típex líquido — CM11" },
      { name: "description", content: "Escribe tu texto y obtén la hoja A4 con la chuleta, o usa la plantilla en PDF editable." },
      { property: "og:title", content: "Chuleta típex líquido — CM11" },
      { property: "og:description", content: "Escribe tu chuleta y obtén la hoja A4 lista para imprimir." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: LoadError,
  notFoundComponent: () => <p className="p-10 text-center">No encontrado.</p>,
  component: Chuleta,
});

function LoadError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
      <p>No se ha podido cargar la página.</p>
      <button
        className="underline underline-offset-4"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Reintentar
      </button>
    </main>
  );
}

function Chuleta() {
  const data = Route.useLoaderData();
  return (
    <>
      <SiteHeader />
      <main className="flex-1 animate-in fade-in duration-500">
        <div className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"
          >
            <ArrowLeft className="size-4" />
            Apartados
          </Link>
          <h1 className="mt-4 font-display text-4xl font-bold tracking-tight sm:text-6xl">{data.title}</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted-foreground">{data.intro}</p>

          <div className="mt-8">
            <ChuletaEditor fondoUrl={data.fondoUrl} />
          </div>

          <h2 className="mt-14 font-display text-3xl font-bold tracking-tight">Plantilla en blanco</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Si prefieres escribir directamente sobre el PDF, ábrelo y haz clic en el centro de la etiqueta.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild size="lg" className="rounded-full font-semibold">
              <a href={data.downloadUrl} download="chuleta-tipex-liquido.pdf">
                <Download />
                Descargar PDF
              </a>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full">
              <a href={data.pdfUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink />
                Abrir en pestaña nueva
              </a>
            </Button>
          </div>

          <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="glass-card overflow-hidden">
              <iframe
                src={data.pdfUrl}
                title="Plantilla PDF: chuleta típex líquido"
                className="h-[70vh] min-h-[28rem] w-full bg-card"
              />
            </div>
            <aside>
              <h3 className="font-display text-2xl font-bold">Cómo usarla</h3>
              <ol className="mt-4 space-y-4">
                {data.steps.map((step, i) => (
                  <li key={step} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 text-sm">
                    <span className="flex size-7 items-center justify-center rounded-full bg-primary font-display font-bold text-primary-foreground">
                      {i + 1}
                    </span>
                    <span className="pt-1">{step}</span>
                  </li>
                ))}
              </ol>
            </aside>
          </div>
        </div>
      </main>
    </>
  );
}
