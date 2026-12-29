import type { Capability } from "./permissions";

/** The office navigation as plain data (no icons), shared by the desktop sidebar and the mobile app's menu. A missing `cap` means visible to everyone in the office app. */
export type NavItem = { href: string; label: string; cap?: Capability | Capability[] };
const FIN: Capability[] = ["manage_budget", "record_expenses", "record_payments"];
export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: "", items: [{ href: "/dashboard", label: "Overview" }, { href: "/attendance", label: "Attendance", cap: ["manage_operations", "manage_budget", "record_expenses", "record_payments"] }] },
  { label: "Projects", items: [{ href: "/projects", label: "All Projects" }, { href: "/timeline", label: "Timeline" }, { href: "/calendar", label: "Calendar" }, { href: "/map", label: "Map" }] },
  { label: "Operations", items: [{ href: "/tasks", label: "Tasks", cap: "manage_operations" }, { href: "/workforce", label: "Workforce", cap: "manage_operations" }, { href: "/contractors", label: "Contractors" }, { href: "/materials", label: "Materials", cap: "manage_operations" }, { href: "/inventory", label: "Inventory" }, { href: "/procurement", label: "Procurement" }, { href: "/rfis", label: "RFIs", cap: "manage_operations" }, { href: "/change-orders", label: "Change orders", cap: ["manage_operations", "approve_change_orders"] }, { href: "/suppliers", label: "Suppliers" }] },
  { label: "Finance", items: [{ href: "/bills", label: "Contractor bills" }, { href: "/budget", label: "Budget", cap: FIN }, { href: "/expenses", label: "Expenses", cap: FIN }, { href: "/payments", label: "Payments", cap: FIN }] },
  { label: "Site", items: [{ href: "/photos", label: "Progress Photos", cap: "manage_operations" }, { href: "/inspections", label: "Inspections", cap: "manage_operations" }, { href: "/safety", label: "Safety", cap: "manage_operations" }, { href: "/issues", label: "Issues", cap: "manage_operations" }] },
  { label: "Documents", items: [{ href: "/documents", label: "Documents" }, { href: "/drawings", label: "Drawings", cap: "manage_operations" }] },
  { label: "Insights", items: [{ href: "/ask", label: "Ask ZUARI" }, { href: "/analytics", label: "Analytics" }, { href: "/reports", label: "Reports", cap: "manage_operations" }, { href: "/exports", label: "Export & import" }] },
  { label: "Company", items: [{ href: "/team", label: "Team", cap: "add_team_members" }, { href: "/settings", label: "Settings", cap: "manage_company_settings" }] },
];
