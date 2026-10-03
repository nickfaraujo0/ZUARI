import type { Role } from "./enums";

/**
 * The fixed set of things a role can be granted or denied. Every server action and page guard checks one of
 * these — there's no free-text or per-record permission, only this catalogue.
 *
 * `group` is for the editor UI. Enforcement stays on the server; clients use this only to show or hide UI.
 */
export const CAPABILITIES = [
  { id: "create_projects", label: "Create new projects", group: "Company", note: "Existing projects are managed under Operations, not here." },
  { id: "manage_company_settings", label: "Company settings", group: "Company", note: "Profile, phase template, escalation rules — and this role editor." },
  { id: "add_team_members", label: "Add people & reset passwords", group: "Company", note: "" },
  { id: "deactivate_accounts", label: "Deactivate / reactivate accounts", group: "Company", note: "" },
  { id: "manage_operations", label: "Manage day-to-day operations", group: "Operations", note: "Projects, tasks, workforce, materials, procurement, inventory, documents, inspections, safety records." },
  { id: "record_site_activity", label: "Record site activity", group: "Operations", note: "Progress, attendance, stock movements, issues, delays — from desktop or ZUARI Site." },
  { id: "upload_documents", label: "Upload documents & drawings", group: "Operations", note: "" },
  { id: "manage_budget", label: "Set project budgets", group: "Finance", note: "" },
  { id: "record_expenses", label: "Record & delete expenses", group: "Finance", note: "" },
  { id: "record_payments", label: "Mark expenses paid, invoice bills", group: "Finance", note: "" },
  { id: "approve_purchase_orders", label: "Approve purchase orders", group: "Approvals", note: "" },
  { id: "approve_expenses", label: "Approve expenses", group: "Approvals", note: "" },
  { id: "approve_change_orders", label: "Approve change orders", group: "Approvals", note: "Adds the approved amount to the project budget" },
  { id: "certify_bills", label: "Certify contractor bills", group: "Approvals", note: "" },
] as const;

export type Capability = (typeof CAPABILITIES)[number]["id"];
export const CAP_IDS = CAPABILITIES.map((c) => c.id) as Capability[];
export const isCapability = (s: string): s is Capability => (CAP_IDS as string[]).includes(s);
export const CAP_LABEL: Record<Capability, string> = Object.fromEntries(CAPABILITIES.map((c) => [c.id, c.label])) as Record<Capability, string>;
export const CAP_GROUPS = [...new Set(CAPABILITIES.map((c) => c.group))];

/** What each built-in role can do. Fallback for anyone without a custom role. */
export const DEFAULT_CAPS: Record<Role, Capability[]> = {
  DIRECTOR: [...CAP_IDS],
  PROJECT_MANAGER: ["manage_operations", "add_team_members", "record_site_activity", "upload_documents"],
  ACCOUNTANT: ["manage_budget", "record_expenses", "record_payments"],
  SITE_ENGINEER: ["record_site_activity", "upload_documents"],
  SITE_SUPERVISOR: ["record_site_activity"],
  CONTRACTOR: ["record_site_activity"],
};

export const ROLE_LABEL_FOR_TEMPLATE: Record<Role, string> = {
  DIRECTOR: "Director", PROJECT_MANAGER: "Project Manager", ACCOUNTANT: "Accountant",
  SITE_ENGINEER: "Site Engineer", SITE_SUPERVISOR: "Site Supervisor", CONTRACTOR: "Contractor",
};
