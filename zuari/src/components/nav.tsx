"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, CalendarCheck, FolderKanban, ListChecks, TriangleAlert, Images, Users, HardHat, Package, Truck, Wallet, Receipt, FileText, BarChart3, Settings, Smartphone, CalendarDays, MapPin, GanttChartSquare, Building2, Store, Banknote, FileBarChart, Ruler, ClipboardCheck, ShieldCheck, ReceiptText, ArrowDownUp, Sparkles, Boxes, FileDiff, CircleHelp } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Capability } from "@/lib/permissions";
import { NAV_GROUPS, type NavItem } from "@/lib/nav-data";

const ICONS: Record<string, Icon> = {
  "/dashboard": LayoutDashboard, "/projects": FolderKanban, "/timeline": GanttChartSquare, "/calendar": CalendarDays, "/map": MapPin,
  "/tasks": ListChecks, "/workforce": HardHat, "/attendance": CalendarCheck, "/contractors": Building2, "/materials": Package, "/inventory": Boxes, "/procurement": Truck, "/rfis": CircleHelp, "/change-orders": FileDiff, "/suppliers": Store,
  "/bills": ReceiptText, "/budget": Wallet, "/expenses": Receipt, "/payments": Banknote,
  "/photos": Images, "/inspections": ClipboardCheck, "/safety": ShieldCheck, "/issues": TriangleAlert,
  "/documents": FileText, "/drawings": Ruler, "/ask": Sparkles, "/analytics": BarChart3, "/reports": FileBarChart, "/exports": ArrowDownUp, "/team": Users, "/settings": Settings,
};
type Icon = React.ComponentType<{ className?: string }>;
type Item = NavItem;

export function NavLinks({ caps }: { caps: Capability[] }) {
  const path = usePathname();
  const has = (c: Capability) => caps.includes(c);
  const allowed = (i: Item) => !i.cap || (Array.isArray(i.cap) ? i.cap.some(has) : has(i.cap));
  return (
    <nav className="space-y-5">
      {NAV_GROUPS.map((g, gi) => {
        const items = g.items.filter(allowed);
        if (!items.length) return null;
        return (
          <div key={gi}>
            {g.label && <p className="mb-1.5 px-3 text-[10px] font-medium uppercase tracking-[0.2em] text-ivory/40">{g.label}</p>}
            <ul className="space-y-0.5">
              {items.map((it) => {
                const Icon = ICONS[it.href], active = path === it.href || (it.href !== "/dashboard" && path.startsWith(it.href + "/")) || (it.href !== "/dashboard" && path === it.href);
                return <li key={it.href}><Link href={it.href} aria-current={active ? "page" : undefined} className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] transition", active ? "bg-ivory/12 font-medium text-ivory" : "text-ivory/70 hover:bg-ivory/8 hover:text-ivory")}><Icon className="size-4" />{it.label}</Link></li>;
              })}
            </ul>
          </div>
        );
      })}
      <Link href="/site" className="mt-2 flex items-center gap-3 rounded-lg border border-ivory/15 px-3 py-2 text-[13px] text-ivory/80 hover:bg-ivory/8"><Smartphone className="size-4" />Open ZUARI Site</Link>
    </nav>
  );
}
