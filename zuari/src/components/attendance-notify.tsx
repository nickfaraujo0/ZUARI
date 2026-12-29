"use client";
import { useState, useTransition } from "react";
import { Bell, Loader2 } from "lucide-react";
import { sendAttendanceSummary } from "@/actions/workforce";
import type { Session } from "@/lib/attendance-card";
import { useT } from "./i18n";
import { toast } from "./toast";

const fmtClock = (ms: number) => new Date(ms).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toUpperCase();

/** "Send to Directors": one notification per site and session, replaced (not repeated) when sent again. */
export function AttendanceNotify({ projectId, session, sentAt, disabled }: { projectId: string; session: Session; sentAt?: string; disabled?: boolean }) {
  const tr = useT();
  const [sent, setSent] = useState<Partial<Record<Session, string>>>({});
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const at = sent[session] ?? sentAt;
  const send = () => {
    const fd = new FormData();
    fd.set("projectId", projectId); fd.set("session", session);
    start(async () => {
      const res = await sendAttendanceSummary(null, fd);
      if (res?.error) setError(res.error);
      else { setError(""); setSent((x) => ({ ...x, [session]: fmtClock(Date.now()) })); toast(res?.message ?? tr("Sent")); }
    });
  };
  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <p className="flex items-center gap-2 text-sm font-semibold"><Bell className="size-4 text-river" />{session === "morning" ? tr("Done with the morning check-in?") : tr("Done with the evening check-out?")}</p>
      <p className="mt-1 text-xs text-muted">{at ? `${tr("Sent to the Directors at")} ${at}. ${tr("Sending again replaces it with the latest numbers.")}` : tr("Send the Directors a summary of who is on site.")}</p>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{tr(error)}</p>}
      <button type="button" disabled={busy || disabled} onClick={send} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-river text-sm font-semibold text-river disabled:opacity-40">{busy ? <Loader2 className="size-4 animate-spin" /> : <Bell className="size-4" />}{at ? tr("Send again") : tr("Send to Directors")}</button>
    </div>
  );
}
