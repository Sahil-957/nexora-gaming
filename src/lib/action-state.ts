import type { z } from "zod";

/** The shape every form server action returns, consumed by `useActionState`. */
export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Extra values a form may need back (for example a dev-mode OTP). */
  data?: Record<string, string | number | boolean | null>;
} | null;

export function fail(message: string, fieldErrors?: Record<string, string[] | undefined>): ActionState {
  return { ok: false, message, fieldErrors };
}

export function ok(message?: string, data?: NonNullable<ActionState>["data"]): ActionState {
  return { ok: true, message, data };
}

export function invalid(error: z.ZodError): ActionState {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return { ok: false, message: "Please check the highlighted fields.", fieldErrors };
}

/** FormData → plain object of strings (files and repeated keys are ignored). */
export function formValues(formData: FormData) {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") values[key] = value;
  }
  return values;
}
