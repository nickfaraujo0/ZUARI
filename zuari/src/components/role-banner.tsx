import { Eye, Repeat } from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { stopViewing, workAs } from "@/actions/switch";
import { ROLE_LABEL } from "@/lib/utils";

/** Always-visible strip while a Director views the app as someone else, or while someone works in one of their extra roles. */
export function RoleBanner({ u, switchHref }: { u: SessionUser; switchHref: string }) {
  if (u.viewer) {
    return (
      <div role="status" className="sticky top-0 z-40 flex items-center gap-2 bg-amber-500 px-4 py-2 text-[13px] font-medium text-river-deep print:hidden">
        <Eye className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate">Viewing as <b>{u.name}</b> · {ROLE_LABEL[u.role]}. Anything you do is logged as done by {u.viewer.name}.</span>
        <a href={switchHref} className="shrink-0 underline">Switch</a>
        <form action={stopViewing}><button className="shrink-0 rounded-md bg-river-deep px-2.5 py-1 text-xs font-semibold text-ivory">Stop viewing</button></form>
      </div>
    );
  }
  if (u.role !== u.roles[0]) {
    return (
      <div role="status" className="flex items-center gap-2 bg-river px-4 py-1.5 text-[13px] text-ivory print:hidden">
        <Repeat className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate">Working as <b>{ROLE_LABEL[u.role]}</b></span>
        <form action={workAs}><input type="hidden" name="role" value={u.roles[0]} /><button className="shrink-0 rounded-md bg-ivory/15 px-2.5 py-1 text-xs font-semibold">Back to {ROLE_LABEL[u.roles[0]]}</button></form>
      </div>
    );
  }
  return null;
}
