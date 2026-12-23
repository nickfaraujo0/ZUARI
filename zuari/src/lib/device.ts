// Which layout a visitor gets: the phone layout (ZUARI Site at /site) or the desktop Command Center.
// Pure helpers, shared by server code and the "switch view" route.

/** Phones only: tablets and computers get the desktop layout, which fits them. */
export const isPhoneUA = (ua: string) => /iPhone|iPod|Android.+Mobile|Windows Phone|Mobile.+Firefox/i.test(ua) && !/iPad|Tablet/i.test(ua);

/** Cookie set when someone picks a layout by hand ("Open full dashboard" on a phone, or "Phone view"). */
export const VIEW_COOKIE = "zuari-view";
export type ViewChoice = "phone" | "desktop";

/** Roles that have a desktop home and may also use the phone layout. Accountants work on the desktop only. */
export const hasPhoneLayout = (role: string) => role !== "ACCOUNTANT";

/** Should this office user be sent to the phone layout? Site roles always are, so they are not asked about here. */
export function prefersPhone(ua: string, choice: string | undefined, role: string) {
  if (!hasPhoneLayout(role)) return false;
  if (choice === "desktop") return false;
  if (choice === "phone") return true;
  return isPhoneUA(ua);
}
