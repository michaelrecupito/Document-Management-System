"use client";

import { ActionForm } from "@/components/action-form";
import { buttonClass, Field, inputClass } from "@/components/ui";
import { createGroup, setGroupMembers, updateGroup } from "./actions";

export function CreateGroupForm() {
  return (
    <ActionForm action={createGroup} submitLabel="Create group" submitClassName={buttonClass}>
      <Field label="Name" htmlFor="name" hint="For example a site, shift, team or department.">
        <input id="name" name="name" required maxLength={120} className={inputClass} />
      </Field>
      <Field label="Description (optional)" htmlFor="description">
        <input id="description" name="description" maxLength={1000} className={inputClass} />
      </Field>
    </ActionForm>
  );
}

export function EditGroupForm(props: { groupId: string; name: string; description: string | null; isActive: boolean }) {
  return (
    <ActionForm action={updateGroup} submitLabel="Save group" submitClassName={buttonClass}>
      <input type="hidden" name="groupId" value={props.groupId} />
      <Field label="Name" htmlFor="name">
        <input id="name" name="name" defaultValue={props.name} required maxLength={120} className={inputClass} />
      </Field>
      <Field label="Description" htmlFor="description">
        <input id="description" name="description" defaultValue={props.description ?? ""} maxLength={1000} className={inputClass} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="isActive" defaultChecked={props.isActive} />
        Active (inactive groups are hidden from pickers; nothing is deleted)
      </label>
    </ActionForm>
  );
}

export function MembersForm({
  groupId,
  people,
  memberIds,
}: {
  groupId: string;
  people: { id: string; name: string; status: string }[];
  memberIds: string[];
}) {
  return (
    <ActionForm action={setGroupMembers} submitLabel="Save members" submitClassName={buttonClass}>
      <input type="hidden" name="groupId" value={groupId} />
      <div className="grid max-h-96 gap-1 overflow-y-auto sm:grid-cols-2">
        {people.map((p) => (
          <label key={p.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="userIds" value={p.id} defaultChecked={memberIds.includes(p.id)} />
            {p.name}
            {p.status !== "active" && <span className="text-xs text-slate-500">({p.status === "invited" ? "pending" : p.status})</span>}
          </label>
        ))}
      </div>
    </ActionForm>
  );
}
