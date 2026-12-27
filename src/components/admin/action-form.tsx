"use client";

import { createContext, startTransition, use, useActionState, useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { FormMessage, withToast } from "@/components/shared/form";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

const FormContext = createContext<{ state: ActionState; pending: boolean }>({ state: null, pending: false });

/**
 * A form bound to a server action. Unlike a bare `<form action>`, it keeps what
 * the person typed when validation fails, shows field errors next to the
 * inputs (via FormField) and toasts the result.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  closeOnSuccess = false,
  confirm,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  /** Clear the inputs after a successful submit (for "add" forms). */
  resetOnSuccess?: boolean;
  /** Close the surrounding <details> after a successful submit. */
  closeOnSuccess?: boolean;
  /** Ask before submitting. */
  confirm?: string;
}) {
  const [state, dispatch, pending] = useActionState(withToast(action), null);
  const formRef = useRef<HTMLFormElement>(null);
  const handled = useRef<ActionState>(null);

  useEffect(() => {
    if (!state || state === handled.current) return;
    handled.current = state;
    if (state.ok) {
      if (resetOnSuccess) formRef.current?.reset();
      if (closeOnSuccess) formRef.current?.closest("details")?.removeAttribute("open");
    }
  }, [state, resetOnSuccess, closeOnSuccess]);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (confirm && !window.confirm(confirm)) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const formData = new FormData(event.currentTarget, submitter);
    startTransition(() => dispatch(formData));
  }

  return (
    <FormContext value={{ state, pending }}>
      <form ref={formRef} onSubmit={onSubmit} className={className} noValidate>
        {children}
        {state && !state.ok && <FormMessage state={state} className="mt-4" />}
      </form>
    </FormContext>
  );
}

/** Label + control with the matching validation error from the surrounding ActionForm. */
export function FormField({
  label,
  name,
  id,
  hint,
  className,
  children,
}: {
  label: string;
  /** The field name the server action validates (used to look up its error). */
  name: string;
  /** The control's id, when it differs from the name (several forms on one page). */
  id?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const { state } = use(FormContext);
  const errors = state?.fieldErrors?.[name];
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={id ?? name} className="text-sm font-medium text-foreground/90">
        {label}
      </label>
      {children}
      {errors?.length ? (
        <p className="text-xs text-destructive" role="alert">
          {errors[0]}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** Submit button for an ActionForm, with a spinner while the action runs. */
export function Submit({
  children,
  className,
  variant,
  size = "lg",
  name,
  value,
}: {
  children: React.ReactNode;
  className?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  name?: string;
  value?: string;
}) {
  const { pending } = use(FormContext);
  return (
    <Button type="submit" variant={variant} size={size} disabled={pending} className={className} name={name} value={value}>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}

/**
 * A single button that runs a server action with fixed fields — status
 * toggles, deletes and other quick actions. Pass `confirm` for anything
 * destructive.
 */
export function ActionButton({
  action,
  fields,
  confirm,
  children,
  className,
  variant = "outline",
  size = "sm",
  title,
}: {
  action: Action;
  fields: Record<string, string>;
  confirm?: string;
  children: React.ReactNode;
  className?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  title?: string;
}) {
  // Toasts fire from the action itself, so they still show when the action removes this button's row.
  const [, dispatch, pending] = useActionState(withToast(action), null);

  function onClick() {
    if (pending) return;
    if (confirm && !window.confirm(confirm)) return;
    const formData = new FormData();
    for (const [key, value] of Object.entries(fields)) formData.set(key, value);
    startTransition(() => dispatch(formData));
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={onClick}
      disabled={pending}
      className={cn(className)}
      title={title}
    >
      {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}
