/**
 * Enum values mirrored from the web app's Prisma schema (zuari/prisma/schema.prisma).
 * `npm run check:prisma` fails if the two drift apart.
 */
export const ROLES = ["DIRECTOR", "PROJECT_MANAGER", "SITE_ENGINEER", "SITE_SUPERVISOR", "CONTRACTOR", "ACCOUNTANT"] as const;
/** Roles that can be given to people today. The others stay in the schema (so they can return) but nobody holds them. */
export const ACTIVE_ROLES = ["DIRECTOR", "SITE_ENGINEER", "ACCOUNTANT"] as const;
export const PROJECT_TYPES = ["RESIDENTIAL", "COMMERCIAL", "HOSPITALITY", "INSTITUTIONAL", "OTHER"] as const;
export const PROJECT_STATUSES = ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED"] as const;
export const TASK_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "VERIFIED"] as const;
export const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const ISSUE_STATUSES = ["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;

export type Role = (typeof ROLES)[number];
export type ProjectType = (typeof PROJECT_TYPES)[number];
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Severity = (typeof SEVERITIES)[number];
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

/** Maps a shared constant name to the Prisma enum it must match. */
export const PRISMA_ENUMS = {
  Role: ROLES,
  ProjectType: PROJECT_TYPES,
  ProjectStatus: PROJECT_STATUSES,
  TaskStatus: TASK_STATUSES,
  Priority: PRIORITIES,
  Severity: SEVERITIES,
  IssueStatus: ISSUE_STATUSES,
} as const;
