import { MOBILE_MAX_AGE, signToken } from "@/lib/auth";
import { UserError } from "@/lib/access";
import { verifyLogin } from "@/lib/login";
import { prisma } from "@/lib/db";
import { profileJson } from "@/lib/mobile";
import { loginRequest } from "@zuari/shared/api";

export async function POST(req: Request) {
  const parsed = loginRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter your email and password." }, { status: 400 });
  const b = parsed.data;
  try {
    const user = await verifyLogin(b.email, b.password);
    const full = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, include: { company: true, customRole: true } });
    return Response.json({ token: await signToken(user.id, user.tokenVersion, MOBILE_MAX_AGE), ...profileJson({ ...full, roles: [full.role], viewer: null }) });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 401 });
    console.error("[mobile login]", e);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
