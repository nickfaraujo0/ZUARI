import { CUSTOM_ROLES_ENABLED } from "@/lib/roles";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasCap } from "@/lib/access";
import { CAP_LABEL, ROLE_LABEL_FOR_TEMPLATE } from "@/lib/permissions";
import { Card, CardHead, EmptyState, LinkButton, PageHeader } from "@/components/ui";

export const metadata = { title: "Roles & permissions" };

export default async function Roles() {
  if (!CUSTOM_ROLES_ENABLED) notFound();
  const u = await requireUser();
  if (!hasCap(u, "manage_company_settings")) notFound();
  const roles = await prisma.customRole.findMany({ where: { companyId: u.companyId }, include: { _count: { select: { users: true } } }, orderBy: { createdAt: "asc" } });
  return (
    <>
      <PageHeader title="Roles & permissions" sub="Custom roles start from a built-in role and let you grant or withhold specific capabilities." actions={<LinkButton href="/settings/roles/new">New role</LinkButton>} />
      <Card>
        <CardHead title={`${roles.length} custom role${roles.length === 1 ? "" : "s"}`} />
        {!roles.length ? (
          <EmptyState icon={<ShieldCheck className="size-5" />} title="No custom roles yet" body="Directors and project managers already have their standard permissions — create a custom role when you need something in between, like a site accountant who can also approve small expenses." action={<LinkButton href="/settings/roles/new">New role</LinkButton>} />
        ) : (
          <ul className="divide-y divide-line/70 border-t border-line/70">
            {roles.map((r) => (
              <li key={r.id}><Link href={`/settings/roles/${r.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-stone-50">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{r.name}</span>
                  <span className="block truncate text-xs text-muted">Behaves like {ROLE_LABEL_FOR_TEMPLATE[r.baseRole]}{r.description ? ` · ${r.description}` : ""}</span>
                </span>
                <span className="hidden max-w-[280px] truncate text-xs text-muted md:block">{r.permissions.length ? r.permissions.map((p) => CAP_LABEL[p as keyof typeof CAP_LABEL] ?? p).join(", ") : "No capabilities granted"}</span>
                <span className="w-24 shrink-0 text-right text-xs text-muted">{r._count.users} {r._count.users === 1 ? "person" : "people"}</span>
              </Link></li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
