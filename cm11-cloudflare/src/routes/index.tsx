import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { getSections } from "@/lib/gate.functions";

export const Route = createFileRoute("/")({
  loader: () => getSections(),
  head: () => ({
    meta: [
      { title: "CM11 — Apartados" },
      { name: "description", content: "CM11: zona privada con plantillas y recursos por apartados." },
      { property: "og:title", content: "CM11 — Apartados" },
      { property: "og:description", content: "Zona privada con plantillas y recursos por apartados." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: LoadError,
  notFoundComponent: () => <p className="p-10 text-center">No encontrado.</p>,
  component: Index,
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

function Index() {
  const { sections } = Route.useLoaderData();
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col items-center justify-center px-5 py-12 animate-in fade-in duration-500">
        <h1 className="font-display text-5xl font-bold tracking-tight md:text-7xl">
          CM11<span className="text-primary">.</span>
        </h1>
        <p className="mt-3 text-muted-foreground">Elige un apartado</p>
        <ul className="mt-8 grid w-full max-w-md gap-4">
          {sections.map((section) => (
            <li key={section.slug}>
              <Link
                to="/chuleta-tipex-liquido"
                className="glass-card glass-card-hover grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-6 py-7"
              >
                <span className="min-w-0">
                  <span className="block font-display text-2xl font-bold">{section.title}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{section.summary}</span>
                </span>
                <ArrowRight className="size-5 shrink-0 text-primary" />
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
