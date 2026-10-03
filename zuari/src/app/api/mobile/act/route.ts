import { api } from "@/lib/mobile";
import { UserError } from "@/lib/access";
import { approvePO } from "@/actions/procurement";
import { approveExpense, payExpense } from "@/actions/finance";
import { certifyBill, invoiceBill, reopenBill } from "@/actions/bills";
import { decideChangeOrder } from "@/actions/changeorders";
import { answerRfi, setRfiClosed } from "@/actions/rfis";
import { startOfToday, toInputDate } from "@/lib/utils";

type Act = (prev: null, fd: FormData) => Promise<{ error?: string; message?: string } | null>;
// Allowlist of what the phone app may trigger: the same server actions as the web app, so permissions and rules are identical.
const ACTIONS: Record<string, { run: Act; idField: string; extra?: () => Record<string, string> }> = {
  approvePO: { run: approvePO, idField: "poId" },
  approveExpense: { run: approveExpense, idField: "id" },
  payExpense: { run: payExpense, idField: "id", extra: () => ({ paidOn: toInputDate(startOfToday()) }) },
  certifyBill: { run: certifyBill, idField: "id" },
  reopenBill: { run: reopenBill, idField: "id" },
  invoiceBill: { run: invoiceBill, idField: "id" },
  decideChangeOrder: { run: decideChangeOrder, idField: "id" },
  answerRfi: { run: answerRfi, idField: "id" },
  setRfiClosed: { run: setRfiClosed, idField: "id" },
};

export const POST = api(async (_u, req) => {
  const b = (await req.json().catch(() => null)) as { action?: string; id?: string; values?: Record<string, string> } | null;
  const def = b?.action ? ACTIONS[b.action] : undefined;
  if (!b || !def || !b.id) throw new UserError("Unknown action.");
  const fd = new FormData();
  fd.set(def.idField, b.id);
  for (const [k, v] of Object.entries({ ...(b.values ?? {}), ...(def.extra?.() ?? {}) })) fd.set(k, String(v));
  const res = await def.run(null, fd);
  if (res?.error) throw new UserError(res.error);
  return { ok: true, message: res?.message };
});
