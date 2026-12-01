"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/action-form";
import { buttonClass, Field, inputClass } from "@/components/ui";
import { requestReset } from "./actions";

export function RequestResetForm() {
  const [state, action, pending] = useActionState(requestReset, null);
  return (
    <form action={action} className="space-y-4">
      <Field label="Work email" htmlFor="email">
        <input id="email" name="email" type="email" autoComplete="username" required className={inputClass} />
      </Field>
      <FormMessage state={state} />
      <button type="submit" className={`${buttonClass} w-full`} disabled={pending}>
        {pending ? "Sending…" : "Email me a reset link"}
      </button>
    </form>
  );
}
