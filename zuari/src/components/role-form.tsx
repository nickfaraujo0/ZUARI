"use client";
import { useState } from "react";
import { createRole, updateRole } from "@/actions/roles";
import { ActionForm } from "./forms";
import { Field, inputCls } from "./ui";
import { cn } from "@/lib/utils";

type Cap = { id: string; label: string; group: string; note: string };
type RoleOpt = { value: string; label: string };

/**
 * Create or edit a custom role: a name, the base role it behaves like (app + data scope — fixed once created),
 * and which capabilities it grants. "Start from" just pre-checks a built-in role's defaults; every box stays editable.
 */
export function RoleForm({ groups, defaults, roleOptions, initial }: {
  groups: { group: string; caps: Cap[] }[];
  defaults: Record<string, string[]>;
  roleOptions: RoleOpt[];
  initial?: { id: string; name: string; description: string; baseRole: string; baseRoleLabel: string; permissions: string[] };
}) {
  const [baseRole, setBaseRole] = useState(initial?.baseRole ?? "");
  const [perms, setPerms] = useState<Set<string>>(new Set(initial?.permissions ?? []));
  const toggle = (id: string) => setPerms((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const startFrom = (role: string) => { setBaseRole(role); setPerms(new Set(defaults[role] ?? [])); };

  return (
    <ActionForm action={initial ? updateRole : createRole} submit={initial ? "Save role" : "Create role"}>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Role name"><input name="name" required defaultValue={initial?.name} placeholder="e.g. Site Accountant" className={inputCls} /></Field>
        {initial ? (
          <Field label="Behaves like" hint="Fixed — decides the app shell and which projects they see."><input disabled value={initial.baseRoleLabel} className={cn(inputCls, "bg-stone-50 text-muted")} /></Field>
        ) : (
          <Field label="Starting point" hint="Decides the app shell and which projects they see; also pre-fills the checkboxes below.">
            <select name="baseRole" required value={baseRole} onChange={(e) => startFrom(e.target.value)} className={cn(inputCls, "pr-8")}>
              <option value="">Choose…</option>
              {roleOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
        )}
      </div>
      <Field label="Description (optional)" className="mt-4"><input name="description" defaultValue={initial?.description} maxLength={200} placeholder="Who this role is for" className={inputCls} /></Field>

      {initial && (
        <button type="button" onClick={() => startFrom(initial.baseRole)} className="mt-4 text-xs font-medium text-river hover:underline">Reset to {initial.baseRoleLabel} defaults</button>
      )}

      <div className="mt-5 space-y-5">
        {groups.map((g) => (
          <div key={g.group}>
            <p className="mb-2 text-xs font-medium uppercase tracking-[0.14em] text-muted">{g.group}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {g.caps.map((c) => (
                <label key={c.id} className="flex items-start gap-2.5 rounded-lg border border-line bg-white px-3 py-2.5 has-[:checked]:border-river has-[:checked]:bg-river/5">
                  <input type="checkbox" name={`perm_${c.id}`} checked={perms.has(c.id)} onChange={() => toggle(c.id)} className="mt-0.5 size-4 accent-[#123C36]" />
                  <span><span className="block text-sm font-medium">{c.label}</span>{c.note && <span className="block text-xs text-muted">{c.note}</span>}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
    </ActionForm>
  );
}
