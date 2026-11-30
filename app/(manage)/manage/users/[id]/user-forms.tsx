"use client";

import { ActionForm } from "@/components/action-form";
import { AccessFields, GroupCheckboxes, type GroupOption } from "@/components/access-fields";
import { buttonClass, dangerButtonClass, Field, inputClass, secondaryButtonClass } from "@/components/ui";
import type { AccessLevel, OversightScope } from "@/lib/auth/access";
import {
  deactivateUser,
  reactivateUser,
  reblockUser,
  reissueInvitation,
  resendInvitation,
  resetUserMfa,
  revokeInvitation,
  updateAccess,
  updateDetails,
  updateMemberships,
} from "../actions";

export function DetailsForm(props: {
  userId: string;
  fullName: string;
  employeeNumber: string | null;
  jobTitle: string | null;
  hiredOn: string | null;
}) {
  return (
    <ActionForm action={updateDetails} submitLabel="Save details" submitClassName={buttonClass}>
      <input type="hidden" name="userId" value={props.userId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="fullName">
          <input id="fullName" name="fullName" defaultValue={props.fullName} required maxLength={200} className={inputClass} />
        </Field>
        <Field label="Employee number" htmlFor="employeeNumber">
          <input id="employeeNumber" name="employeeNumber" defaultValue={props.employeeNumber ?? ""} maxLength={50} className={inputClass} />
        </Field>
        <Field label="Job title" htmlFor="jobTitle">
          <input id="jobTitle" name="jobTitle" defaultValue={props.jobTitle ?? ""} maxLength={120} className={inputClass} />
        </Field>
        <Field label="Hire date" htmlFor="hiredOn">
          <input id="hiredOn" name="hiredOn" type="date" defaultValue={props.hiredOn ?? ""} className={inputClass} />
        </Field>
      </div>
    </ActionForm>
  );
}

export function AccessForm(props: {
  userId: string;
  groups: GroupOption[];
  level: AccessLevel;
  scope: OversightScope | null;
  scopeGroupIds: string[];
}) {
  return (
    <ActionForm action={updateAccess} submitLabel="Save access" submitClassName={buttonClass}>
      <input type="hidden" name="userId" value={props.userId} />
      <AccessFields groups={props.groups} defaultLevel={props.level} defaultScope={props.scope} defaultScopeGroupIds={props.scopeGroupIds} />
    </ActionForm>
  );
}

export function MembershipsForm({ userId, groups, groupIds }: { userId: string; groups: GroupOption[]; groupIds: string[] }) {
  return (
    <ActionForm action={updateMemberships} submitLabel="Save groups" submitClassName={buttonClass}>
      <input type="hidden" name="userId" value={userId} />
      <GroupCheckboxes name="groupIds" groups={groups} defaultChecked={groupIds} />
    </ActionForm>
  );
}

export function DeactivateForm({ userId, name }: { userId: string; name: string }) {
  return (
    <ActionForm
      action={deactivateUser}
      submitLabel="Deactivate"
      submitClassName={dangerButtonClass}
      confirmText={`Deactivate ${name}? They lose access immediately. Their history is kept.`}
    >
      <input type="hidden" name="userId" value={userId} />
      <Field label="Reason (kept in the audit log)" htmlFor="reason">
        <input id="reason" name="reason" required minLength={3} maxLength={500} className={inputClass} />
      </Field>
    </ActionForm>
  );
}

export function ReactivateForm({ userId }: { userId: string }) {
  return (
    <ActionForm action={reactivateUser} submitLabel="Reactivate" submitClassName={buttonClass}>
      <input type="hidden" name="userId" value={userId} />
    </ActionForm>
  );
}

export function ReblockForm({ userId }: { userId: string }) {
  return (
    <ActionForm action={reblockUser} submitLabel="Block sign-in again" submitClassName={secondaryButtonClass}>
      <input type="hidden" name="userId" value={userId} />
    </ActionForm>
  );
}

export function ResetMfaForm({ userId, name }: { userId: string; name: string }) {
  return (
    <ActionForm
      action={resetUserMfa}
      submitLabel="Reset authenticator"
      submitClassName={secondaryButtonClass}
      confirmText={`Remove ${name}'s authenticator app? They will be signed out and must set up a new one.`}
    >
      <input type="hidden" name="userId" value={userId} />
    </ActionForm>
  );
}

export function InvitationButtons({ invitationId }: { invitationId: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionForm action={resendInvitation} submitLabel="Resend invitation" submitClassName={secondaryButtonClass} className="flex items-center gap-2">
        <input type="hidden" name="invitationId" value={invitationId} />
      </ActionForm>
      <ActionForm
        action={revokeInvitation}
        submitLabel="Revoke invitation"
        submitClassName={secondaryButtonClass}
        confirmText="Revoke this invitation? The pending account will be blocked."
        className="flex items-center gap-2"
      >
        <input type="hidden" name="invitationId" value={invitationId} />
      </ActionForm>
    </div>
  );
}

export function ReissueForm({ userId }: { userId: string }) {
  return (
    <ActionForm action={reissueInvitation} submitLabel="Reissue invitation" submitClassName={secondaryButtonClass}>
      <input type="hidden" name="userId" value={userId} />
    </ActionForm>
  );
}
