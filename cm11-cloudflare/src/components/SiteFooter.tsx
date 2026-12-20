import { Link } from "@tanstack/react-router";

export function SiteFooter() {
  return (
    <footer className="px-5 py-6 text-center text-sm text-muted-foreground">
      <Link to="/aviso-legal" className="underline-offset-4 transition-colors hover:text-primary hover:underline">
        Aviso legal
      </Link>
    </footer>
  );
}
