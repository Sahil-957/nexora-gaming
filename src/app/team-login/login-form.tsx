"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/shared/form";
import { teamLogin } from "@/server/actions/auth";

export function TeamLoginForm() {
  const [state, action] = useActionState(teamLogin, null);

  return (
    <form action={action} className="grid gap-4" noValidate>
      <Field label="Email" name="email" errors={state?.fieldErrors?.email}>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          className="field-input"
          aria-invalid={Boolean(state?.fieldErrors?.email)}
        />
      </Field>
      <Field label="Password" name="password" errors={state?.fieldErrors?.password}>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="field-input"
          aria-invalid={Boolean(state?.fieldErrors?.password)}
        />
      </Field>
      <FormMessage state={state} />
      <SubmitButton marketing className="mt-2 w-full" pendingLabel="Signing in…">
        Sign in
      </SubmitButton>
    </form>
  );
}
