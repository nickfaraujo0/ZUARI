import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { syncOverdueNotifications } from "@/lib/services";
import { RegisterSW } from "@/components/register-sw";
import { I18nProvider } from "@/components/i18n";
import { SyncStatus } from "@/components/sync-status";
import { LiveRefresh } from "@/components/live-refresh";
import { RoleBanner } from "@/components/role-banner";
import { SiteNav } from "@/components/site-nav";
import { Toaster } from "@/components/toast";
import { hasCap, projectScope } from "@/lib/access";
import { waitingOnYou } from "@/lib/dashboard";
import { isSiteRole } from "@/lib/roles";

export const metadata = { title: { default: "ZUARI Site", template: "%s · ZUARI Site" } };

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  if (u.role === "ACCOUNTANT") redirect("/dashboard"); // finance role: no site app
  await syncOverdueNotifications(u);
  const inApp = ((await headers()).get("user-agent") ?? "").includes("ZuariApp"); // the phone app supplies its own tab bar
  const office = !isSiteRole(u.role);
  const [unread, waiting] = await Promise.all([
    prisma.notification.count({ where: { userId: u.id, readAt: null } }),
    office ? prisma.project.findMany({ where: projectScope(u), select: { id: true } }).then((ps) => waitingOnYou(u, ps.map((p) => p.id))).then((w) => w.length) : 0,
  ]);
  return (
    <div className="tap-feedback min-h-dvh bg-stone-200/50">
      <div className={`relative mx-auto min-h-dvh max-w-[480px] bg-ivory shadow-xl ${inApp ? "pb-6" : "pb-28"}`}><I18nProvider locale={u.locale}><RoleBanner u={u} switchHref="/site/switch" />{children}<RegisterSW /><SyncStatus userId={u.id} /><LiveRefresh /><Toaster />{!inApp && <SiteNav unread={unread} office={office} waiting={waiting} canScan={u.role !== "CONTRACTOR" && hasCap(u, "record_site_activity")} />}</I18nProvider></div>
    </div>
  );
}
