import { resetPassword, setExtraRoles, setUserActive } from "@/actions/users";
import { viewAs } from "@/actions/switch";
import { assignRole } from "@/actions/roles";
import { ActionForm, AutoSelect, ConfirmSubmit } from "./forms";

export function UserAdmin({ id, name, active, canDeactivate, canReset, roleOptions, currentRoleId, canAssignRole, baseRoleLabel, extraRoleChoices, canViewAs }: {
  id: string; name: string; active: boolean; canDeactivate: boolean; canReset: boolean;
  roleOptions?: { value: string; label: string }[]; currentRoleId?: string | null; canAssignRole?: boolean; baseRoleLabel?: string;
  /** Directors only: the other roles this person could also hold, ticked if they already do. */
  extraRoleChoices?: { value: string; label: string; checked: boolean }[];
  canViewAs?: boolean;
}) {
  return (
    <details className="group text-right">
      <summary className="cursor-pointer list-none text-xs font-medium text-river hover:underline">Manage</summary>
      <div className="mt-2 w-48 space-y-2 rounded-lg border border-line bg-stone-50 p-3 text-left">
        {canAssignRole && roleOptions && roleOptions.length > 0 && (
          <ActionForm action={assignRole} hideSubmit>
            <input type="hidden" name="userId" value={id} />
            <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted">Role</span>
            <AutoSelect name="customRoleId" defaultValue={currentRoleId ?? ""} className="w-full" options={[{ value: "", label: `Standard ${baseRoleLabel ?? ""}` }, ...roleOptions]} />
          </ActionForm>
        )}
        {extraRoleChoices && extraRoleChoices.length > 0 && active && (
          <ActionForm action={setExtraRoles} submit="Save roles" variant="secondary" size="sm" submitClass="!mt-1">
            <input type="hidden" name="userId" value={id} />
            <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted">Can also work as</span>
            {extraRoleChoices.map((r) => (
              <label key={r.value} className="flex items-center gap-2 py-0.5 text-xs"><input type="checkbox" name="extraRoles" value={r.value} defaultChecked={r.checked} className="size-3.5 accent-river" />{r.label}</label>
            ))}
          </ActionForm>
        )}
        {canViewAs && active && (
          <form action={viewAs}><input type="hidden" name="userId" value={id} /><button className="w-full rounded-md border border-line bg-white px-2 py-1.5 text-xs font-medium text-river hover:bg-stone-100">View the app as {name.split(" ")[0]}</button></form>
        )}
        {canReset && active && <ActionForm action={resetPassword} submit="Reset password" variant="secondary" size="sm" submitClass="!mt-0"><input type="hidden" name="userId" value={id} /></ActionForm>}
        {canDeactivate && (
          <ActionForm action={setUserActive} hideSubmit>
            <input type="hidden" name="userId" value={id} /><input type="hidden" name="active" value={active ? "false" : "true"} />
            <ConfirmSubmit message={active ? `Deactivate ${name}? They will be signed out and unable to sign in.` : `Reactivate ${name}?`} className={`text-xs hover:underline ${active ? "text-red-700" : "text-river"}`}>{active ? "Deactivate account" : "Reactivate account"}</ConfirmSubmit>
          </ActionForm>
        )}
      </div>
    </details>
  );
}
