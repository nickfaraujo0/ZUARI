"use client";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { btn } from "./ui";

/** Shown when a page throws. Retry re-renders the segment; nothing the person typed was saved by this failure. */
export function ErrorView({ reset, home, homeLabel }: { reset: () => void; home: string; homeLabel: string }) {
  return (
    <div className="px-6 py-20 text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-white shadow-card ring-1 ring-line"><TriangleAlert className="size-6 text-laterite" /></span>
      <h1 className="mt-6 font-serif text-4xl font-semibold text-river-deep">Something went wrong</h1>
      <p className="mx-auto mt-3 max-w-sm text-sm text-muted">This page hit a problem. Try again; if it keeps happening, check your connection or tell your project manager.</p>
      <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        <button onClick={reset} className={`${btn("primary", "lg")} w-full sm:w-auto`}>Try again</button>
        <Link href={home} className="flex min-h-11 items-center px-3 text-sm font-medium text-river hover:underline">{homeLabel}</Link>
      </div>
    </div>
  );
}
