"use client";

import { useActionState, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Field, FormMessage, SubmitButton } from "@/components/shared/form";
import { displayPhone } from "@/lib/format";
import type { ActionState } from "@/lib/action-state";
import { requestLoginOtp, verifyLoginOtp } from "@/server/actions/auth";

/** Two steps: enter mobile number → enter the code (and a name on first sign-in). */
export function LoginForm({ next }: { next: string }) {
  const [requestState, requestAction] = useActionState(requestLoginOtp, null);
  // Remembers which "code sent" result the visitor backed out of, so a fresh send shows the code step again.
  const [dismissed, setDismissed] = useState<ActionState>(null);
  const editingPhone = dismissed !== null && dismissed === requestState;

  const sent = requestState?.ok ? requestState.data : null;
  const phone = sent ? String(sent.phone) : "";
  const isNew = Boolean(sent?.isNew);
  const devCode = sent?.devCode ? String(sent.devCode) : null;

  if (!sent || editingPhone) {
    return (
      <form action={requestAction} className="grid gap-4" noValidate>
        <Field
          label="Mobile number"
          name="phone"
          errors={requestState?.fieldErrors?.phone}
          hint="We will text you a 6-digit code. No password needed."
        >
          <div className="flex">
            <span className="grid h-11 place-items-center rounded-l-lg border border-r-0 border-input bg-white/5 px-3 text-sm text-muted-foreground">
              +91
            </span>
            <input
              id="phone"
              name="phone"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="98765 43210"
              required
              autoFocus
              className="field-input rounded-l-none"
              aria-invalid={Boolean(requestState?.fieldErrors?.phone)}
            />
          </div>
        </Field>
        {requestState && !requestState.ok && !requestState.fieldErrors && <FormMessage state={requestState} />}
        <SubmitButton marketing className="mt-1 w-full" pendingLabel="Sending code…">
          Continue
        </SubmitButton>
      </form>
    );
  }

  return (
    <VerifyStep
      key={`${phone}:${devCode ?? ""}`}
      phone={phone}
      next={next}
      isNew={isNew}
      devCode={devCode}
      onChangePhone={() => setDismissed(requestState)}
    />
  );
}

function VerifyStep({
  phone,
  next,
  isNew,
  devCode,
  onChangePhone,
}: {
  phone: string;
  next: string;
  isNew: boolean;
  devCode: string | null;
  onChangePhone: () => void;
}) {
  const [verifyState, verifyAction] = useActionState(verifyLoginOtp, null);
  const [code, setCode] = useState("");

  return (
    <form action={verifyAction} className="grid gap-4" noValidate>
      <input type="hidden" name="phone" value={phone} />
      <input type="hidden" name="next" value={next} />

      <p className="text-sm text-muted-foreground">
        Code sent to <span className="font-medium text-foreground">{displayPhone(phone)}</span>.{" "}
        <button
          type="button"
          onClick={onChangePhone}
          className="inline-flex items-center gap-1 text-foreground underline-offset-4 hover:underline"
        >
          <ArrowLeft className="size-3" aria-hidden /> Change
        </button>
      </p>

      {isNew && (
        <Field
          label="Your name"
          name="name"
          errors={verifyState?.fieldErrors?.name}
          hint="Looks like your first time here. This creates your account."
        >
          <input
            id="name"
            name="name"
            autoComplete="name"
            required
            className="field-input"
            aria-invalid={Boolean(verifyState?.fieldErrors?.name)}
          />
        </Field>
      )}

      <Field label="6-digit code" name="code" errors={verifyState?.fieldErrors?.code}>
        <input
          id="code"
          name="code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="••••••"
          required
          autoFocus={!isNew}
          className="field-input font-mono text-lg tracking-[0.5em]"
          aria-invalid={Boolean(verifyState?.fieldErrors?.code)}
        />
      </Field>

      {devCode && (
        <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
          Development mode: SMS is not connected yet, so your code is shown here —{" "}
          <button type="button" className="font-mono font-semibold underline" onClick={() => setCode(devCode)}>
            {devCode}
          </button>
        </p>
      )}

      {verifyState && !verifyState.ok && !verifyState.fieldErrors && <FormMessage state={verifyState} />}

      <SubmitButton marketing className="mt-1 w-full" pendingLabel="Checking…">
        {isNew ? "Create account" : "Sign in"}
      </SubmitButton>
    </form>
  );
}
