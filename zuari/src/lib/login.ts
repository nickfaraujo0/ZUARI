import "server-only";
import { prisma } from "./db";
import { UserError } from "./access";
import { verifyPassword } from "./auth";
import { clear, clientIp, hit, peek } from "./ratelimit";

const DUMMY = "$2b$11$C6UzMDM.H6dfI/f/IKcEeO5n1o0mV0m9oGZ0y1XyQ8oX0m8lZ1S3e";
const MIN = 60_000;
// Failed attempts only. Each tier answers a different attack:
const PAIR = { max: 5, window: 15 * MIN };    // one person guessing one account from one address
const ACCOUNT = { max: 30, window: 60 * MIN };  // slow guessing spread over many addresses
const ADDRESS = { max: 20, window: 15 * MIN };  // one address spraying many accounts

const blocked = (sec: number) => new UserError(`Too many failed attempts. Try again in ${Math.ceil(sec / 60)} minutes.`);

/** Forget an account's failed-login counters (after a successful sign-in, a password reset or an admin reset). */
export const clearLoginLimits = (userId: string) => clear(`login:${userId}:`);

/**
 * Password check, shared by the web form and the mobile API. Because the lockout is keyed on account *and*
 * address, someone typing a victim's email repeatedly cannot lock the real user out from their own phone.
 */
export async function verifyLogin(email: string, password: string) {
  const ip = await clientIp();
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  const keys = { ip: `login:ip:${ip}`, pair: user && `login:${user.id}:pair:${ip}`, acct: user && `login:${user.id}:acct` };

  for (const [key, rule] of [[keys.ip, ADDRESS], [keys.pair, PAIR], [keys.acct, ACCOUNT]] as const) {
    if (!key) continue;
    const r = await peek(key, rule.max);
    if (!r.allowed) throw blocked(r.retryAfterSec);
  }

  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY); // constant-ish time
  if (!user || !user.active || !ok) {
    await Promise.all([hit(keys.ip, ADDRESS.max, ADDRESS.window), keys.pair && hit(keys.pair, PAIR.max, PAIR.window), keys.acct && hit(keys.acct, ACCOUNT.max, ACCOUNT.window)]);
    throw new UserError("Invalid email or password.");
  }
  await clearLoginLimits(user.id);
  return user;
}
