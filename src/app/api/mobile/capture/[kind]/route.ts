import { getUser } from "@/lib/auth";
import { reportIssue, submitProgress, submitSiteUpdate } from "@/actions/capture";
import { markAttendance } from "@/actions/workforce";
import { MAX_PHOTO, MAX_PHOTOS } from "@/lib/storage";

/** Largest body we will even start reading: every photo at its limit plus room for the text fields. */
const MAX_BODY = MAX_PHOTOS * MAX_PHOTO + 1024 * 1024;
const ACTIONS = { progress: submitProgress, issue: reportIssue, update: submitSiteUpdate, attendance: markAttendance } as const;

/** Multipart POST. Runs the same server action as the web form, so permissions, validation and de-duplication (clientId) are identical. */
export async function POST(req: Request, ctx: { params: Promise<{ kind: string }> }) {
  if (!(await getUser())) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const act = ACTIONS[(await ctx.params).kind as keyof typeof ACTIONS];
  if (!act) return Response.json({ error: "Unknown capture type." }, { status: 404 });
  // Refuse oversized uploads from the header alone, before the body is buffered into memory.
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY) return Response.json({ error: "That upload is too large. Send fewer or smaller photos." }, { status: 413 });
  const res = await act(null, await req.formData());
  return res?.error ? Response.json({ error: res.error }, { status: 400 }) : Response.json({ ok: true, message: res?.message });
}
