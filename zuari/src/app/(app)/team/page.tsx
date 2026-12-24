import { ACTIVE_ROLES } from "@zuari/shared";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasCap, isDirector, requireManagerPage } from "@/lib/access";
import { NewUserForm } from "@/components/user-form";
import { UserAdmin } from "@/components/user-admin";
import { Avatar, Card, CardHead, Chip, PageHeader } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/utils";
import { isSiteRole } from "@/lib/roles";

export const metadata = { title: "Team" };

export default async function Team() {
  const u = await requireUser();
  requireManagerPage(u, "add_team_members");
  const [all] = await Promise.all([
    prisma.user.findMany({ where: { companyId: u.companyId }, include: { memberships: { include: { project: { select: { name: true } } } }, customRole: { select: { id: true, name: true } } }, orderBy: [{ role: "asc" }, { name: "asc" }] }),
  ]);
  const people = all.filter((p) => p.active), inactive = all.filter((p) => !p.active);
  const isDirectorNow = hasCap(u, "manage_company_settings");
  const canDeactivate = hasCap(u, "deactivate_accounts"), canAdd = hasCap(u, "add_team_members");
  const Row = ({ p }: { p: (typeof all)[number] }) => (
    <li className="flex items-start gap-3 px-5 py-3">
      <Avatar name={p.name} size={38} />
      <div className="min-w-0 flex-1"><p className="text-sm font-medium">{p.name}{p.id === u.id && <span className="ml-2 text-xs font-normal text-muted">(you)</span>}</p><p className="truncate text-xs text-muted">{p.email}{p.phone ? ` · ${p.phone}` : ""}</p></div>
      <div className="hidden max-w-[200px] flex-wrap justify-end gap-1 md:flex">{p.memberships.slice(0, 2).map((m) => <Chip key={m.id}>{m.project.name}</Chip>)}{p.memberships.length > 2 && <Chip>+{p.memberships.length - 2}</Chip>}</div>
      <div className="flex flex-col items-end gap-2">
        <div className="flex flex-wrap justify-end gap-1"><Chip tone={p.role === "DIRECTOR" ? "dark" : p.role === "ACCOUNTANT" ? "amber" : "sand"}>{ROLE_LABEL[p.role]}</Chip>{p.extraRoles.filter((r) => r !== p.role).map((r) => <Chip key={r}>+ {ROLE_LABEL[r]}</Chip>)}</div>
        {((p.id !== u.id && (canAdd || isSiteRole(p.role))) || (p.id === u.id && isDirectorNow)) && (
          <UserAdmin id={p.id} name={p.name} active={p.active} canDeactivate={canDeactivate && p.id !== u.id} canReset={canAdd && p.id !== u.id}
            canAssignRole={false} roleOptions={[]} currentRoleId={null} baseRoleLabel={ROLE_LABEL[p.role]}
            extraRoleChoices={isDirectorNow ? ACTIVE_ROLES.filter((r) => r !== p.role).map((r) => ({ value: r, label: ROLE_LABEL[r], checked: p.extraRoles.includes(r) })) : undefined}
            canViewAs={isDirectorNow && !u.viewer && p.id !== u.id} />
        )}
      </div>
    </li>
  );
  return (
    <>
      <PageHeader title="Team" sub={`${people.length} people at ${u.company.name}`} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Card><CardHead title="People" /><ul className="divide-y divide-line/70 border-t border-line/70">{people.map((p) => <Row key={p.id} p={p} />)}</ul></Card>
          {inactive.length > 0 && <Card><CardHead title="Deactivated" sub="Cannot sign in" /><ul className="divide-y divide-line/70 border-t border-line/70 opacity-75">{inactive.map((p) => <Row key={p.id} p={p} />)}</ul></Card>}
        </div>
        <Card className="h-fit p-5"><h2 className="mb-1 text-[15px] font-semibold">Add a team member</h2><p className="mb-4 text-xs text-muted">Add them to projects afterwards from a project&apos;s Team tab, or by assigning a task.</p><NewUserForm director={isDirector(u)} /></Card>
      </div>
    </>
  );
}
