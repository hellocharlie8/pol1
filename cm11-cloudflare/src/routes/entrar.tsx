import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAccessStatus, unlockSite } from "@/lib/gate.functions";

export const Route = createFileRoute("/entrar")({
  beforeLoad: async () => {
    const { unlocked } = await getAccessStatus();
    if (unlocked) throw redirect({ to: "/" });
  },
  head: () => ({
    meta: [
      { title: "Entrar — CM11" },
      { name: "description", content: "Acceso privado a CM11. Introduce la contraseña para entrar." },
      { property: "og:title", content: "Entrar — CM11" },
      { property: "og:description", content: "Acceso privado a CM11." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Entrar,
});

function Entrar() {
  const router = useRouter();
  const unlock = useServerFn(unlockSite);
  const [wrong, setWrong] = useState(false);
  const submit = useMutation({
    mutationFn: (password: string) => unlock({ data: { password } }),
    onSuccess: async ({ ok }) => {
      if (ok) {
        await router.invalidate();
        await router.navigate({ to: "/" });
      } else {
        setWrong(true);
      }
    },
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = new FormData(e.currentTarget).get("password");
    setWrong(false);
    submit.mutate(typeof value === "string" ? value : "");
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-5 py-16 animate-in fade-in duration-500">
      <h1 className="font-display text-5xl font-bold tracking-tight md:text-7xl">
        CM11<span className="text-primary">.</span>
      </h1>
      <p className="mt-3 text-muted-foreground">Introduce la contraseña para entrar</p>
      <div className="mt-8 w-full max-w-sm">
        <div className="glass-card">
          <form onSubmit={onSubmit} className="space-y-4 p-6">
            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                autoFocus
                required
                maxLength={200}
                className="h-11 rounded-full px-4"
                aria-invalid={wrong}
                aria-describedby={wrong ? "password-error" : undefined}
              />
              {wrong && (
                <p id="password-error" role="alert" className="text-sm text-destructive">
                  Contraseña incorrecta. Inténtalo de nuevo.
                </p>
              )}
              {submit.isError && (
                <p role="alert" className="text-sm text-destructive">
                  No se ha podido comprobar la contraseña. Vuelve a intentarlo.
                </p>
              )}
            </div>
            <Button type="submit" size="lg" className="w-full rounded-full font-semibold" disabled={submit.isPending}>
              <Lock />
              {submit.isPending ? "Comprobando…" : "Entrar"}
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
