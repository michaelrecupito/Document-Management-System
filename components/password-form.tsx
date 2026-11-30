"use client";

import { useActionState } from "react";
import type { ActionState } from "@/lib/action-state";
import { FormMessage } from "./action-form";
import { buttonClass, Field, inputClass } from "./ui";

export function PasswordForm({
  action,
  submitLabel,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="space-y-4">
      <Field label="New password" htmlFor="password" hint="At least 12 characters, with upper and lowercase letters and a number.">
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={12} required className={inputClass} />
      </Field>
      <Field label="Confirm password" htmlFor="confirm">
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={12} required className={inputClass} />
      </Field>
      <FormMessage state={state} />
      <button type="submit" className={`${buttonClass} w-full`} disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
