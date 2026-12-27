"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { ActionState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";

/** Label + control + hint + validation error, wired for accessibility. */
export function Field({
  label,
  name,
  hint,
  errors,
  className,
  children,
}: {
  label: string;
  name: string;
  hint?: string;
  errors?: string[];
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={name} className="text-sm font-medium text-foreground/90">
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

/** Submit button that shows a spinner while its form's action is running. */
export function SubmitButton({
  children,
  className,
  variant,
  size,
  pendingLabel,
  marketing = false,
  disabled,
  ...props
}: Omit<React.ComponentProps<"button">, "type"> & {
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  pendingLabel?: string;
  /** Use the public-site pill button style instead of the admin Button. */
  marketing?: boolean;
}) {
  const { pending } = useFormStatus();
  const content = (
    <>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {pending && pendingLabel ? pendingLabel : children}
    </>
  );
  if (marketing) {
    return (
      <button type="submit" disabled={pending || disabled} className={cn("btn btn-primary", className)} {...props}>
        {content}
      </button>
    );
  }
  return (
    <Button
      type="submit"
      variant={variant}
      size={size ?? "lg"}
      disabled={pending || disabled}
      className={className}
      {...(props as object)}
    >
      {content}
    </Button>
  );
}

/** Inline result message for a form action. */
export function FormMessage({ state, className }: { state: ActionState; className?: string }) {
  if (!state?.message) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={cn(
        "rounded-lg border px-3 py-2 text-sm",
        state.ok
          ? "border-success/30 bg-success/10 text-success"
          : "border-destructive/30 bg-destructive/10 text-destructive",
        className,
      )}
    >
      {state.message}
    </p>
  );
}

type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * Wraps a server action so its result is toasted as soon as it returns.
 * Use this rather than an effect when the action may remove the very button
 * that triggered it (ending a session, deleting a row): an effect would be
 * discarded with the component and the confirmation would never show.
 */
export function withToast(action: FormAction, options: { errors?: boolean } = {}): FormAction {
  return async (prev, formData) => {
    const result = await action(prev, formData);
    if (result?.message) {
      if (result.ok) toast.success(result.message);
      else if (options.errors !== false) toast.error(result.message);
    }
    return result;
  };
}

/** Shows a toast whenever an action state with a message arrives. */
export function useActionToast(state: ActionState) {
  const last = useRef<ActionState>(null);
  useEffect(() => {
    if (!state || state === last.current) return;
    last.current = state;
    if (!state.message) return;
    if (state.ok) toast.success(state.message);
    else toast.error(state.message);
  }, [state]);
}
