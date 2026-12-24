import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { canSwitch } from "@/lib/switching";
import { SiteHeader } from "@/components/site-ui";
import { SwitchPanel } from "@/components/switch-panel";

export const metadata = { title: "Switch role" };

export default async function SiteSwitchRole() {
  const u = await requireUser();
  if (!canSwitch(u)) notFound();
  return <><SiteHeader title="Switch role" back="/site/more" /><div className="p-5"><SwitchPanel u={u} /></div></>;
}
