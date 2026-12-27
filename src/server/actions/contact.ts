"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { fail, formValues, invalid, ok, type ActionState } from "@/lib/action-state";
import { normalisePhone } from "@/lib/format";

const MAX_MESSAGES_PER_HOUR = 5;

const contactSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(80, "That name is too long."),
  phone: z
    .string()
    .trim()
    .transform((value, ctx) => {
      const phone = normalisePhone(value);
      if (!phone) {
        ctx.addIssue({ code: "custom", message: "Enter a valid 10-digit mobile number." });
        return z.NEVER;
      }
      return phone;
    }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(120, "That email is too long.")
    .refine((value) => value === "" || z.email().safeParse(value).success, "Enter a valid email address."),
  message: z
    .string()
    .trim()
    .min(10, "Please write at least 10 characters.")
    .max(1000, "Please keep your message under 1000 characters."),
});

/** Stores a message from the public contact form for the team to read in the admin. */
export async function sendContactMessage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = formValues(formData);

  // Honeypot: real visitors never see or fill this field. Pretend it worked.
  if (values.website) return ok("Thanks — your message has been sent.");

  const parsed = contactSchema.safeParse({
    name: values.name ?? "",
    phone: values.phone ?? "",
    email: values.email ?? "",
    message: values.message ?? "",
  });
  if (!parsed.success) return invalid(parsed.error);
  const { name, phone, email, message } = parsed.data;

  const recent = await db.contactMessage.count({
    where: { phone, createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) } },
  });
  if (recent >= MAX_MESSAGES_PER_HOUR) {
    return fail("You have sent several messages recently. Please try again in an hour.");
  }

  try {
    await db.contactMessage.create({ data: { name, phone, email: email || null, message } });
  } catch (error) {
    console.error("[contact] failed to store message", error);
    return fail("We could not send your message. Please try again.");
  }

  return ok("Thanks — your message has been sent. We will get back to you soon.");
}
