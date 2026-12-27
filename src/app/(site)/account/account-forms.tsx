"use client";

import { useActionState, useState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/shared/form";
import { requestCancellation, updateProfile } from "@/server/actions/account";

export function ProfileForm({ fullName, email }: { fullName: string; email: string }) {
  const [state, action] = useActionState(updateProfile, null);
  return (
    <form action={action} className="grid gap-4" noValidate>
      <Field label="Full name" name="fullName" errors={state?.fieldErrors?.fullName}>
        <input
          id="fullName"
          name="fullName"
          defaultValue={fullName}
          autoComplete="name"
          required
          className="field-input"
          aria-invalid={Boolean(state?.fieldErrors?.fullName)}
        />
      </Field>
      <Field label="Email (optional)" name="email" errors={state?.fieldErrors?.email} hint="For booking receipts, once email is enabled.">
        <input
          id="email"
          name="email"
          type="email"
          defaultValue={email}
          autoComplete="email"
          className="field-input"
          aria-invalid={Boolean(state?.fieldErrors?.email)}
        />
      </Field>
      <FormMessage state={state} />
      <SubmitButton marketing className="w-fit" pendingLabel="Saving…">
        Save profile
      </SubmitButton>
    </form>
  );
}

export function CancelRequest({ bookingId }: { bookingId: string }) {
  const [state, action] = useActionState(requestCancellation, null);
  const [open, setOpen] = useState(false);

  if (state?.ok) return <p className="text-sm text-success">{state.message}</p>;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm text-muted-foreground underline-offset-4 hover:text-destructive hover:underline"
      >
        Request cancellation
      </button>
    );
  }

  return (
    <form action={action} className="grid w-full gap-3 rounded-xl border border-line bg-white/[0.02] p-4">
      <input type="hidden" name="bookingId" value={bookingId} />
      <Field label="Reason (optional)" name={`note-${bookingId}`} errors={state?.fieldErrors?.note}>
        <input id={`note-${bookingId}`} name="note" maxLength={300} className="field-input" placeholder="Change of plans" />
      </Field>
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton marketing className="h-10 bg-destructive px-5 shadow-none" pendingLabel="Sending…">
          Ask to cancel
        </SubmitButton>
        <button type="button" className="btn btn-ghost h-10 px-5" onClick={() => setOpen(false)}>
          Keep booking
        </button>
      </div>
    </form>
  );
}
