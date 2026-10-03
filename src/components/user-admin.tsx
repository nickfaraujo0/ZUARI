import { resetPassword, setUserActive } from "@/actions/users";
import { assignRole } from "@/actions/roles";
import { ActionForm, AutoSelect, ConfirmSubmit } from "./forms";

export function UserAdmin({ id, name, active, canDeactivate, canReset, roleOptions, currentRoleId, canAssignRole, baseRoleLabel }: {
  id: string; name: string; active: boolean; canDeactivate: boolean; canReset: boolean;
  roleOptions?: { value: string; label: string }[]; currentRoleId?: string | null; canAssignRole?: boolean; baseRoleLabel?: string;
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
