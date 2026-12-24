import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { canSwitch } from "@/lib/switching";
import { PageHeader } from "@/components/ui";
import { SwitchPanel } from "@/components/switch-panel";

export const metadata = { title: "Switch role" };

export default async function SwitchRole() {
  const u = await requireUser();
  if (!canSwitch(u)) notFound();
  return (
    <>
      <PageHeader title="Switch role" sub="Work in another of your roles, or see the app as someone in your team." />
      <div className="max-w-xl"><SwitchPanel u={u} /></div>
    </>
  );
}
