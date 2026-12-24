"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AS_COOKIE, getSignedInUser, homeFor, ROLE_COOKIE, rolesOf } from "@/lib/auth";
import { logActivity } from "@/lib/services";
import { ROLE_LABEL } from "@/lib/utils";

const opts = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, path: "/", maxAge, secure: process.env.NODE_ENV === "production" && process.env.AUTH_INSECURE_COOKIES !== "1" });

async function signedIn() {
  const me = await getSignedInUser();
  if (!me) redirect("/login");
  return me;
}

/** Work in another of your own roles (e.g. a Director who is also the Accountant). Ends any "view as". */
export async function workAs(fd: FormData) {
  const me = await signedIn();
  const role = String(fd.get("role") ?? "") as Role;
  if (!rolesOf(me).includes(role)) redirect(await homeFor(me));
  const jar = await cookies();
  jar.delete(AS_COOKIE);
  if (role === me.role) jar.delete(ROLE_COOKIE);
  else jar.set(ROLE_COOKIE, role, opts(30 * 86400));
  revalidatePath("/", "layout");
  redirect(await homeFor({ role }));
}

/** Directors only: use the app exactly as another active person in the company sees it. */
export async function viewAs(fd: FormData) {
  const me = await signedIn();
  const id = String(fd.get("userId") ?? "");
  const target = rolesOf(me).includes("DIRECTOR") && id !== me.id
    ? await prisma.user.findFirst({ where: { id, companyId: me.companyId, active: true }, select: { id: true, name: true, role: true } })
    : null;
  if (!target) redirect("/switch");
  await logActivity({ companyId: me.companyId, actorId: me.id, type: "TEAM", message: `${me.name} started viewing the app as ${target.name}`, detail: ROLE_LABEL[target.role] });
  (await cookies()).set(AS_COOKIE, target.id, opts(8 * 3600));
  revalidatePath("/", "layout");
  redirect(await homeFor(target));
}

/** Leave "view as" and return to your own account. */
export async function stopViewing() {
  const me = await signedIn();
  const jar = await cookies();
  const was = jar.get(AS_COOKIE)?.value;
  jar.delete(AS_COOKIE);
  if (was) {
    const t = await prisma.user.findFirst({ where: { id: was, companyId: me.companyId }, select: { name: true } });
    if (t) await logActivity({ companyId: me.companyId, actorId: me.id, type: "TEAM", message: `${me.name} stopped viewing the app as ${t.name}` });
  }
  revalidatePath("/", "layout");
  const role = (jar.get(ROLE_COOKIE)?.value as Role | undefined) ?? me.role;
  redirect(await homeFor({ role: rolesOf(me).includes(role) ? role : me.role }));
}
