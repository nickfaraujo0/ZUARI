"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

const POLL_MS = 10_000;

/** True while the person is in the middle of something a refresh could disturb. */
function busy() {
  const a = document.activeElement as HTMLElement | null;
  if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return true;
  if (document.querySelector("dialog[open], [role=dialog], [aria-busy=true]")) return true;
  return false;
}

/**
 * Live updates: while the screen is visible, asks the server every few seconds whether anything changed in the
 * company (see lib/live.ts) and re-renders the page when it did. It checks again right away when the app comes
 * back to the foreground or the connection returns, and waits while the person is typing.
 */
export function LiveRefresh() {
  const router = useRouter();

  useEffect(() => {
    let seen: number | null = null;
    let pending = false;
    let inflight = false;

    const apply = () => {
      if (!pending || busy()) return;
      pending = false;
      router.refresh();
    };

    const check = async () => {
      if (inflight || document.visibilityState !== "visible" || !navigator.onLine) return;
      inflight = true;
      try {
        const r = await fetch("/api/live", { cache: "no-store" });
        if (!r.ok) return;
        const { v } = (await r.json()) as { v: number };
        if (seen !== null && v !== seen) pending = true;
        seen = v;
        apply();
      } catch {
        /* offline or server restarting: try again on the next tick */
      } finally {
        inflight = false;
      }
    };

    void check();
    const timer = setInterval(() => void check(), POLL_MS);
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    const onBlur = () => setTimeout(apply, 0); // finished typing: apply a refresh that was waiting
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    window.addEventListener("online", onVisible);
    document.addEventListener("focusout", onBlur);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      window.removeEventListener("online", onVisible);
      document.removeEventListener("focusout", onBlur);
    };
  }, [router]);

  return null;
}
