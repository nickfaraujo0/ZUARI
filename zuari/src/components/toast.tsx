"use client";
import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";

type Item = { id: number; message: string };
let seq = 0;

/** Fire-and-forget confirmation. Works from anywhere on the client; needs a <Toaster /> mounted in the layout. */
export function toast(message: string) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("zuari-toast", { detail: message }));
}
/** Small haptic tick where supported (Android Chrome); silently ignored elsewhere. */
export const tick = () => { try { navigator.vibrate?.(25); } catch {} };

export function Toaster() {
  const [items, setItems] = useState<Item[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const id = ++seq;
      setItems((l) => [...l.slice(-2), { id, message: String((e as CustomEvent).detail) }]);
      setTimeout(() => setItems((l) => l.filter((i) => i.id !== id)), 3500);
    };
    addEventListener("zuari-toast", on);
    return () => removeEventListener("zuari-toast", on);
  }, []);
  if (!items.length) return null;
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 z-50 mx-auto flex max-w-[480px] flex-col items-center gap-2 px-4">
      {items.map((i) => (
        <div key={i.id} className="flex max-w-full items-center gap-2.5 rounded-2xl bg-river-deep px-4 py-3 text-sm font-medium text-ivory shadow-lg motion-safe:animate-[toast-in_.18s_ease-out]">
          <CheckCircle2 className="size-5 shrink-0 text-mist" />{i.message}
        </div>
      ))}
    </div>
  );
}
