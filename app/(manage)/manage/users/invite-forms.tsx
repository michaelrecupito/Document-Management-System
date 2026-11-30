"use client";

import { ActionForm } from "@/components/action-form";
import { AccessFields, GroupCheckboxes, type GroupOption } from "@/components/access-fields";
import { buttonClass, Field, inputClass, labelClass, secondaryButtonClass } from "@/components/ui";
import { BULK_INVITE_COLUMNS } from "@/lib/invites";
import { bulkInvite, inviteEmployee } from "./actions";

export function InviteForm({ groups }: { groups: GroupOption[] }) {
  return (
    <ActionForm action={inviteEmployee} submitLabel="Send invitation" submitClassName={buttonClass}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="fullName">
          <input id="fullName" name="fullName" required maxLength={200} className={inputClass} />
        </Field>
        <Field label="Work email" htmlFor="email">
          <input id="email" name="email" type="email" required maxLength={320} className={inputClass} />
        </Field>
        <Field label="Employee number (optional)" htmlFor="employeeNumber">
          <input id="employeeNumber" name="employeeNumber" maxLength={50} className={inputClass} />
        </Field>
        <Field label="Job title (optional)" htmlFor="jobTitle">
          <input id="jobTitle" name="jobTitle" maxLength={120} className={inputClass} />
        </Field>
      </div>
      <div>
        <p className={labelClass}>Groups</p>
        <GroupCheckboxes name="groupIds" groups={groups} />
      </div>
      <AccessFields groups={groups} />
    </ActionForm>
  );
}

export function BulkInviteForm() {
  return (
    <ActionForm action={bulkInvite} submitLabel="Upload and invite" submitClassName={secondaryButtonClass}>
      <p className="text-sm text-slate-600">
        CSV with a header row. Required: <code>email</code>, <code>full_name</code>. Optional:{" "}
        {BULK_INVITE_COLUMNS.slice(2).map((c, i) => (
          <span key={c}>
            {i > 0 && ", "}
            <code>{c}</code>
          </span>
        ))}
        . <code>access_level</code> is admin, manager, support or user (default user). <code>scope</code> is global or
        groups. Separate several group names with semicolons.
      </p>
      <input name="file" type="file" accept=".csv,text/csv" required className="block text-sm" />
    </ActionForm>
  );
}
