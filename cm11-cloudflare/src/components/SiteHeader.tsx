import { Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { lockSite } from "@/lib/gate.functions";

export function SiteHeader() {
  const router = useRouter();
  const lock = useServerFn(lockSite);
  const logout = useMutation({
    mutationFn: () => lock(),
    onSuccess: async () => {
      await router.invalidate();
      await router.navigate({ to: "/entrar" });
    },
  });

  return (
    <header>
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-5">
        <Link to="/" className="font-display text-2xl font-bold tracking-tight">
          CM11<span className="text-primary">.</span>
        </Link>
        <Button
          variant="ghost"
          size="sm"
          className="rounded-full text-muted-foreground"
          onClick={() => logout.mutate()}
          disabled={logout.isPending}
        >
          <LogOut />
          Salir
        </Button>
      </div>
    </header>
  );
}
