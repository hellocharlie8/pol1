import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/aviso-legal")({
  head: () => ({
    meta: [
      { title: "Aviso legal — CM11" },
      {
        name: "description",
        content: "Aviso legal de CM11: exención de responsabilidad sobre el uso de la página web.",
      },
      { property: "og:title", content: "Aviso legal — CM11" },
      { property: "og:description", content: "Exención de responsabilidad sobre el uso de la web." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AvisoLegal,
});

function AvisoLegal() {
  return (
    <main className="flex-1">
      <article className="mx-auto max-w-2xl px-5 py-12 sm:py-16">
        <Link
          to="/"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          Volver
        </Link>
        <h1 className="mt-4 font-display text-5xl font-bold tracking-tight">Aviso legal</h1>
        <div className="mt-8 space-y-5 leading-relaxed text-muted-foreground [&_strong]:text-foreground">
          <p>
            Esta página web y todo su contenido se ofrecen únicamente con fines informativos y
            de entretenimiento.
          </p>
          <p>
            <strong>
              Los responsables de esta web no se hacen responsables del uso que cada persona
              haga de la página ni de sus contenidos, plantillas o archivos.
            </strong>{" "}
            Cada usuario es el único responsable de cómo utiliza el material que aquí se
            encuentra y de las consecuencias que pueda tener ese uso.
          </p>
          <p>
            Las marcas, nombres comerciales y logotipos que puedan aparecer pertenecen a sus
            respectivos propietarios. Esta web no tiene ninguna relación con ellos.
          </p>
          <p>Al entrar y utilizar esta página aceptas estas condiciones.</p>
        </div>
      </article>
    </main>
  );
}
