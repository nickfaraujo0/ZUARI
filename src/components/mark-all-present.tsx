"use client";
import { CheckCheck } from "lucide-react";

/** Sets every worker's radio in the surrounding attendance form to Present (still needs Save; individual taps can override). */
export function MarkAllPresent({ label }: { label: string }) {
  return (
    <button type="button" onClick={(e) => e.currentTarget.form?.querySelectorAll<HTMLInputElement>('input[type=radio][value="PRESENT"]').forEach((r) => { r.checked = true; })}
      className="mb-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-semibold text-river ring-1 ring-inset ring-river/40 active:bg-stone-100">
      <CheckCheck className="size-4" />{label}
    </button>
  );
}
