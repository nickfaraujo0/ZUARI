import { z } from "zod";
import { ROLES, TASK_STATUSES } from "./enums";

/**
 * Wire contract for /api/mobile/*. The server validates requests with these and the mobile app derives its
 * response types from them, so a change here is a compile error on whichever side didn't follow.
 */

export const tone = z.enum(["grey", "teal", "green", "amber", "red", "sand", "dark"]);
export type Tone = z.infer<typeof tone>;

export const apiError = z.object({ error: z.string() });

// --- Auth ---------------------------------------------------------------------------------------------
export const loginRequest = z.object({ email: z.string().trim().min(1), password: z.string().min(1) });
export type LoginRequest = z.infer<typeof loginRequest>;

export const user = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.string(), // role label, or a custom role's name — not necessarily one of ROLES
  title: z.string().nullable(),
  locale: z.string(),
  company: z.string(),
});
export type User = z.infer<typeof user>;

export const menuGroup = z.object({ label: z.string(), items: z.array(z.object({ label: z.string(), path: z.string() })) });
export type MenuGroup = z.infer<typeof menuGroup>;

export const profile = z.object({ user, shell: z.enum(["site", "office"]), menu: z.array(menuGroup) });
export type Profile = z.infer<typeof profile>;

export const loginResponse = profile.extend({ token: z.string() });
export type LoginResponse = z.infer<typeof loginResponse>;

export const refreshResponse = z.object({ token: z.string() });
export type RefreshResponse = z.infer<typeof refreshResponse>;

export const baseRole = z.enum(ROLES);

// --- Home / tasks -------------------------------------------------------------------------------------
export const task = z.object({
  id: z.string(),
  title: z.string(),
  status: z.enum(TASK_STATUSES),
  progress: z.number(),
  dueDate: z.string().nullable(),
  priority: z.string(),
  project: z.object({ name: z.string() }),
});
export type Task = z.infer<typeof task>;

export const home = z.object({
  projects: z.array(z.object({ id: z.string(), name: z.string(), location: z.string(), progress: z.number() })),
  tasks: z.array(task),
  counts: z.object({ total: z.number(), completed: z.number(), remaining: z.number() }),
  unread: z.number(),
});
export type Home = z.infer<typeof home>;

export const captureTask = z.object({
  id: z.string(),
  title: z.string(),
  status: z.string(),
  progress: z.number(),
  quantityTotal: z.number().nullable(),
  quantityDone: z.number(),
  quantityUnit: z.string().nullable(),
});
export type CaptureTask = z.infer<typeof captureTask>;

export const captureContext = z.object({
  projects: z.array(z.object({ id: z.string(), name: z.string(), tasks: z.array(captureTask) })),
  suggest: z.object({ block: z.array(z.string()), floor: z.array(z.string()), area: z.array(z.string()) }),
});
export type CaptureContext = z.infer<typeof captureContext>;

// --- Attendance ---------------------------------------------------------------------------------------
export const attendance = z.object({
  projects: z.array(z.object({ id: z.string(), name: z.string() })),
  projectId: z.string().nullable(),
  date: z.string(),
  workers: z.array(z.object({ id: z.string(), name: z.string(), trade: z.string(), contractor: z.string().nullable() })),
  existing: z.record(z.string(), z.object({ status: z.string(), ot: z.number() })),
});
export type Attendance = z.infer<typeof attendance>;

// --- Server-driven native screens ---------------------------------------------------------------------
const badge = z.object({ label: z.string(), tone });

export const row = z.object({
  id: z.string(),
  module: z.string().optional(),
  title: z.string(),
  subtitle: z.string().optional(),
  value: z.string().optional(),
  badge: badge.optional(),
});
export type Row = z.infer<typeof row>;

export const input = z.object({
  name: z.string(),
  label: z.string(),
  type: z.enum(["text", "select"]).optional(),
  options: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
  required: z.boolean().optional(),
  multiline: z.boolean().optional(),
});
export type Input = z.infer<typeof input>;

export const action = z.object({
  label: z.string(),
  action: z.string(),
  id: z.string(),
  tone: z.enum(["primary", "danger"]).optional(),
  confirm: z.string().optional(),
  inputs: z.array(input).optional(),
  params: z.record(z.string(), z.string()).optional(),
});
export type Action = z.infer<typeof action>;

export const detail = z.object({
  title: z.string(),
  subtitle: z.string().optional(),
  badge: badge.optional(),
  sections: z.array(z.object({
    label: z.string().optional(),
    fields: z.array(z.tuple([z.string(), z.string()])).optional(),
    text: z.string().optional(),
    rows: z.array(row).optional(),
  })),
  actions: z.array(action),
});
export type Detail = z.infer<typeof detail>;

export const moduleList = z.object({
  title: z.string(),
  filters: z.array(z.object({ key: z.string(), label: z.string() })),
  empty: z.string(),
  canOpen: z.boolean(),
  rows: z.array(row),
});
export type ModuleList = z.infer<typeof moduleList>;

export const overview = z.object({
  stats: z.array(z.object({ label: z.string(), value: z.string(), tone })),
  waiting: z.array(row),
  projects: z.array(z.object({ id: z.string(), name: z.string(), location: z.string(), progress: z.number(), used: z.string().nullable() })),
});
export type Overview = z.infer<typeof overview>;

export const actRequest = z.object({ action: z.string(), id: z.string(), values: z.record(z.string(), z.string()).default({}) });
export type ActRequest = z.infer<typeof actRequest>;
export const actResponse = z.object({ ok: z.literal(true), message: z.string().optional() });
export type ActResponse = z.infer<typeof actResponse>;
