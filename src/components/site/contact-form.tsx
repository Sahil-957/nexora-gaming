"use client";

import { useActionState, useState } from "react";
import { CircleCheck } from "lucide-react";
import { Field, FormMessage, SubmitButton } from "@/components/shared/form";
import { sendContactMessage } from "@/server/actions/contact";

const MAX_MESSAGE = 1000;

export function ContactForm() {
  const [state, action] = useActionState(sendContactMessage, null);
  // Controlled inputs so a validation error does not wipe what was typed.
  const [values, setValues] = useState({ name: "", phone: "", email: "", message: "" });
  const [sentState, setSentState] = useState<typeof state>(null);
  const errors = state?.fieldErrors;

  const set = (key: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));

  // Show the success panel for the latest successful submission until "send another" is pressed.
  if (state?.ok && state !== sentState) {
    return (
      <div role="status" className="grid place-items-center gap-4 py-10 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-success/15 text-success">
          <CircleCheck className="size-6" aria-hidden />
        </span>
        <div>
          <h3 className="text-xl font-semibold">Message sent</h3>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{state.message}</p>
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setValues({ name: "", phone: "", email: "", message: "" });
            setSentState(state);
          }}
        >
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Your name" name="name" errors={errors?.name}>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            required
            maxLength={80}
            value={values.name}
            onChange={set("name")}
            className="field-input"
            aria-invalid={Boolean(errors?.name)}
          />
        </Field>
        <Field label="Mobile number" name="phone" errors={errors?.phone} hint="10-digit Indian mobile number">
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            maxLength={16}
            value={values.phone}
            onChange={set("phone")}
            className="field-input"
            aria-invalid={Boolean(errors?.phone)}
          />
        </Field>
      </div>

      <Field label="Email (optional)" name="email" errors={errors?.email}>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={120}
          value={values.email}
          onChange={set("email")}
          className="field-input"
          aria-invalid={Boolean(errors?.email)}
        />
      </Field>

      <Field
        label="Message"
        name="message"
        errors={errors?.message}
        hint={`${values.message.length} / ${MAX_MESSAGE}`}
      >
        <textarea
          id="message"
          name="message"
          required
          rows={5}
          maxLength={MAX_MESSAGE}
          value={values.message}
          onChange={set("message")}
          className="field-input"
          placeholder="Group bookings, birthdays, questions…"
          aria-invalid={Boolean(errors?.message)}
        />
      </Field>

      {/* Honeypot for bots: hidden from people and assistive technology. */}
      <div className="absolute -left-[9999px] size-px overflow-hidden" aria-hidden>
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {state && !state.ok && <FormMessage state={state} />}

      <SubmitButton marketing className="w-full sm:w-fit" pendingLabel="Sending…">
        Send message
      </SubmitButton>
    </form>
  );
}
