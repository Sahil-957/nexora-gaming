import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { TeamLoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Team sign-in",
  robots: { index: false, follow: false },
};

export default function TeamLoginPage() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-5 py-12">
      <div className="bg-grid mask-fade-b pointer-events-none absolute inset-0" aria-hidden />
      <div
        className="pointer-events-none absolute top-[-20%] left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-volt/20 blur-[120px]"
        aria-hidden
      />
      <div className="panel-raised relative w-full max-w-sm p-7 sm:p-8">
        <div className="mb-7 grid gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-volt/15 text-volt">
            <ShieldCheck className="size-5" aria-hidden />
          </span>
          <div>
            <h1 className="text-2xl font-semibold">Team sign-in</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              For Nexora Gaming administrators and staff.
            </p>
          </div>
        </div>
        <TeamLoginForm />
        <Suspense>
          <RedirectIfSignedIn />
        </Suspense>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Here to play?{" "}
          <Link href="/login" className="text-foreground underline-offset-4 hover:underline">
            Customer sign-in
          </Link>
        </p>
      </div>
    </main>
  );
}

async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user?.role === "ADMIN") redirect("/admin");
  if (user?.role === "STAFF") redirect("/staff");
  return null;
}
