import type { SessionUser } from "./auth";

/** Whether to offer the "Switch role / View as" screen: someone with several roles, any Director, or a Director currently viewing as someone. */
export const canSwitch = (u: Pick<SessionUser, "roles" | "viewer">) => !!u.viewer || u.roles.length > 1 || u.roles.includes("DIRECTOR");
