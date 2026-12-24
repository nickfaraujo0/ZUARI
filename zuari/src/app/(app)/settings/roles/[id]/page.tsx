import { CUSTOM_ROLES_ENABLED } from "@/lib/roles";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasCap } from "@/lib/access";
import { CAPABILITIES, CAP_GROUPS, DEFAULT_CAPS, ROLE_LABEL_FOR_TEMPLATE } from "@/lib/permissions";
import { deleteRole } from "@/actions/roles";
import { RoleForm } from "@/components/role-form";
import { ActionForm, ConfirmSubmit } from "@/components/forms";
import { Avatar, Card, CardHead, PageHeader } from "@/components/ui";

export const metadata = { title: "Edit role" };

export default async function EditRole({ params }: { params: Promise<{ id: string }> }) {
  if (!CUSTOM_ROLES_ENABLED) notFound();
  const u = await requireUser();
  if (!hasCap(u, "manage_company_settings")) notFound();
  const role = await prisma.customRole.findFirst({ where: { id: (await params).id, companyId: u.companyId }, include: { users: { select: { id: true, name: true, email: true } } } });
  if (!role) notFound();
  const groups = CAP_GROUPS.map((group) => ({ group, caps: CAPABILITIES.filter((c) => c.group === group) }));
  const roleOptions = Object.entries(ROLE_LABEL_FOR_TEMPLATE).map(([value, label]) => ({ value, label }));
  return (
    <>
      <PageHeader title={role.name} sub={`Behaves like ${ROLE_LABEL_FOR_TEMPLATE[role.baseRole]}`} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="p-5">
          <RoleForm groups={groups} defaults={DEFAULT_CAPS} roleOptions={roleOptions}
            initial={{ id: role.id, name: role.name, description: role.description ?? "", baseRole: role.baseRole, baseRoleLabel: ROLE_LABEL_FOR_TEMPLATE[role.baseRole], permissions: role.permissions }} />
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHead title="People with this role" sub={`${role.users.length} ${role.users.length === 1 ? "person" : "people"}`} />
            {!role.users.length ? <p className="px-5 pb-5 text-sm text-muted">Nobody yet — assign it from the Team page.</p> : (
              <ul className="divide-y divide-line/70 border-t border-line/70">{role.users.map((p) => <li key={p.id} className="flex items-center gap-3 px-5 py-3"><Avatar name={p.name} size={32} /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{p.name}</span><span className="block truncate text-xs text-muted">{p.email}</span></span></li>)}</ul>
            )}
          </Card>
          <Card className="p-5">
            <h2 className="mb-1 text-[15px] font-semibold">Delete this role</h2>
            {role.users.length ? (
              <p className="text-xs text-muted">Move everyone off this role first — see the list above.</p>
            ) : (
              <>
                <p className="mb-4 text-xs text-muted">This can&apos;t be undone.</p>
                <ActionForm action={deleteRole} hideSubmit>
                  <input type="hidden" name="id" value={role.id} />
                  <ConfirmSubmit message={`Delete the role "${role.name}"? This can't be undone.`} className="rounded-lg bg-red-50 px-4 py-2 text-sm font-medium text-red-700 ring-1 ring-inset ring-red-200 hover:bg-red-100">Delete role</ConfirmSubmit>
                </ActionForm>
              </>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
