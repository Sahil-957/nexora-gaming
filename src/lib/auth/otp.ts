import "server-only";
import { randomInt } from "node:crypto";
import { db } from "@/lib/db";
import type { OtpPurpose } from "@/generated/prisma/enums";
import { sha256 } from "./password";

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_HOUR = 5;

export type OtpProvider = "dev" | "none";

/**
 * "dev" shows the code to the person requesting it and logs it on the server.
 * No SMS provider is wired yet: add one in `deliver()` (MSG91, Twilio, etc.)
 * and set OTP_PROVIDER to its name. Anything other than "dev" without a
 * provider implementation refuses to send, so codes are never silently lost.
 */
export function otpProvider(): OtpProvider {
  if (process.env.OTP_PROVIDER !== "dev") return "none";
  // Dev mode reveals the code to whoever asks for it, so it must be opted into
  // explicitly on a production build (useful for a private demo only).
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEV_OTP_IN_PRODUCTION !== "true") {
    return "none";
  }
  return "dev";
}

function secret() {
  return process.env.SESSION_SECRET ?? "";
}

function hashCode(phone: string, code: string) {
  return sha256(`${phone}:${code}:${secret()}`);
}

export type SendOtpResult =
  | { ok: true; devCode?: string }
  | { ok: false; error: string };

export async function sendOtp(phone: string, purpose: OtpPurpose): Promise<SendOtpResult> {
  const provider = otpProvider();
  if (provider === "none") {
    return {
      ok: false,
      error: "SMS verification is not configured yet. Please contact the venue.",
    };
  }

  const recent = await db.otpChallenge.count({
    where: { phone, createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) } },
  });
  if (recent >= MAX_SENDS_PER_HOUR) {
    return { ok: false, error: "Too many codes requested. Please try again in an hour." };
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.otpChallenge.create({
    data: {
      phone,
      purpose,
      codeHash: hashCode(phone, code),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
    },
  });

  console.info(`[otp:dev] ${purpose} code for ${phone}: ${code}`);
  return { ok: true, devCode: code };
}

export type VerifyOtpResult = { ok: true } | { ok: false; error: string };

export async function verifyOtp(
  phone: string,
  purpose: OtpPurpose,
  code: string,
): Promise<VerifyOtpResult> {
  const challenge = await db.otpChallenge.findFirst({
    where: { phone, purpose, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!challenge) {
    return { ok: false, error: "That code has expired. Please request a new one." };
  }
  if (challenge.attempts >= MAX_ATTEMPTS) {
    return { ok: false, error: "Too many incorrect attempts. Please request a new code." };
  }
  if (challenge.codeHash !== hashCode(phone, code)) {
    await db.otpChallenge.update({
      where: { id: challenge.id },
      data: { attempts: { increment: 1 } },
    });
    return { ok: false, error: "That code is not correct." };
  }
  await db.otpChallenge.update({
    where: { id: challenge.id },
    data: { consumedAt: new Date() },
  });
  return { ok: true };
}
