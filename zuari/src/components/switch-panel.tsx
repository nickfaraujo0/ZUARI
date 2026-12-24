import { Check, Eye } from "lucide-react";
import type { Role } from "@prisma/client";
import { getSignedInUser, rolesOf, type SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { stopViewing, viewAs, workAs } from "@/actions/switch";
import { ROLE_LABEL } from "@/lib/utils";
import { Avatar } from "./ui";

const ORDER: Role[] = ["DIRECTOR", "SITE_ENGINEER", "ACCOUNTANT"];

/** "Work as" your own roles and, for Directors, "View the app as" anyone active in the company. Used on desktop and phone. */
export async function SwitchPanel({ u }: { u: SessionUser }) {
  const me = await getSignedInUser();
  if (!me) return null;
  const roles = rolesOf(me);
  const director = roles.includes("DIRECTOR");
  const people = director
    ? await prisma.user.findMany({ where: { companyId: me.companyId, active: true, id: { not: me.id } }, select: { id: true, name: true, role: true, title: true }, orderBy: { name: "asc" } })
    : [];
  const groups = ORDER.map((r) => ({ role: r, people: people.filter((p) => p.role === r) })).filter((g) => g.people.length);
  const btn = "flex w-full items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-left text-[15px] hover:bg-stone-50";

  return (
    <div className="space-y-6">
      {u.viewer && (
        <form action={stopViewing}>
          <button className="w-full rounded-xl bg-river px-4 py-3 text-[15px] font-semibold text-ivory">Stop viewing as {u.name}</button>
        </form>
      )}
      {roles.length > 1 && (
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-muted">Work as</h2>
          <div className="space-y-2">
            {roles.map((r) => {
              const current = !u.viewer && u.role === r;
              return (
                <form key={r} action={workAs}>
                  <input type="hidden" name="role" value={r} />
                  <button className={`${btn} ${current ? "border-river ring-2 ring-river/20" : ""}`} aria-current={current || undefined}>
                    <span className="flex-1 font-medium">{ROLE_LABEL[r]}{r === me.role && <span className="ml-2 text-xs font-normal text-muted">main role</span>}</span>
                    {current && <Check className="size-5 text-river" />}
                  </button>
                </form>
              );
            })}
          </div>
        </section>
      )}
      {director && (
        <section>
          <h2 className="mb-1 text-xs font-semibold uppercase tracking-[0.15em] text-muted">View the app as someone</h2>
          <p className="mb-3 text-sm text-muted">See exactly what they see: their projects, tasks and screens. Anything you do while viewing is logged as done by you.</p>
          {groups.length === 0 && <p className="text-sm text-muted">Nobody else is active in the company yet.</p>}
          {groups.map((g) => (
            <div key={g.role} className="mb-4">
              <h3 className="mb-2 text-sm font-semibold">{ROLE_LABEL[g.role]}s</h3>
              <div className="space-y-2">
                {g.people.map((p) => {
                  const current = u.viewer && u.id === p.id;
                  return (
                    <form key={p.id} action={viewAs}>
                      <input type="hidden" name="userId" value={p.id} />
                      <button className={`${btn} ${current ? "border-amber-500 ring-2 ring-amber-500/30" : ""}`}>
                        <Avatar name={p.name} size={34} />
                        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span>{p.title && <span className="block truncate text-xs text-muted">{p.title}</span>}</span>
                        {current ? <span className="text-xs font-semibold text-amber-700">Viewing</span> : <Eye className="size-5 text-river" />}
                      </button>
                    </form>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
