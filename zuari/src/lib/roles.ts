// Role groupings shared by server and client code.
export const SITE_ROLES = ["SITE_ENGINEER", "SITE_SUPERVISOR", "CONTRACTOR"] as const;
/** Custom roles are switched off while ZUARI uses three fixed roles (Director, Site Engineer, Accountant).
 *  Saved custom roles stay in the database; set this to true to bring the role editor back. */
export const CUSTOM_ROLES_ENABLED = false;
export const isSiteRole = (role: string) => (SITE_ROLES as readonly string[]).includes(role);
