import Link from "next/link";
import { Compass } from "lucide-react";
import { LinkButton } from "./ui";

/** Friendly dead-end page. `home` is where the primary button goes; `back` (optional) adds a second, quieter link. */
export function NotFoundView({ home, homeLabel, back, backLabel, compact }: { home: string; homeLabel: string; back?: string; backLabel?: string; compact?: boolean }) {
  return (
    <div className={compact ? "px-6 py-20 text-center" : "px-6 py-24 text-center"}>
      <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-white shadow-card ring-1 ring-line"><Compass className="size-6 text-river" /></span>
      <p className="mt-6 text-xs font-medium uppercase tracking-[0.3em] text-muted">Error 404</p>
      <h1 className="mt-2 font-serif text-4xl font-semibold text-river-deep">We can&apos;t find that page</h1>
      <p className="mx-auto mt-3 max-w-sm text-sm text-muted">The link may be old, mistyped, or the item may have been removed. It could also belong to a project you don&apos;t have access to.</p>
      <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        <LinkButton href={home} size="lg" className="w-full sm:w-auto">{homeLabel}</LinkButton>
        {back && <Link href={back} className="flex min-h-11 items-center px-3 text-sm font-medium text-river hover:underline">{backLabel}</Link>}
      </div>
    </div>
  );
}
