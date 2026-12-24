import { CUSTOM_ROLES_ENABLED } from "@/lib/roles";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { hasCap } from "@/lib/access";
import { CAPABILITIES, CAP_GROUPS, DEFAULT_CAPS, ROLE_LABEL_FOR_TEMPLATE } from "@/lib/permissions";
import { RoleForm } from "@/components/role-form";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "New role" };

export default async function NewRole() {
  if (!CUSTOM_ROLES_ENABLED) notFound();
  const u = await requireUser();
  if (!hasCap(u, "manage_company_settings")) notFound();
  const groups = CAP_GROUPS.map((group) => ({ group, caps: CAPABILITIES.filter((c) => c.group === group) }));
  const roleOptions = Object.entries(ROLE_LABEL_FOR_TEMPLATE).map(([value, label]) => ({ value, label }));
  return (
    <>
      <PageHeader title="New role" sub="Pick a starting point, then adjust what it can do." />
      <Card className="p-5"><RoleForm groups={groups} defaults={DEFAULT_CAPS} roleOptions={roleOptions} /></Card>
    </>
  );
}
