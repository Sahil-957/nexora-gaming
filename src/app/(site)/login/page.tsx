import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Smartphone } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Nexora Gaming with your mobile number to manage your bookings.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="relative grid flex-1 place-items-center overflow-hidden px-5 py-14">
      <div className="bg-grid mask-fade-b pointer-events-none absolute inset-0" aria-hidden />
      <div
        className="pointer-events-none absolute top-[-10%] left-1/2 size-[34rem] -translate-x-1/2 rounded-full bg-volt/15 blur-[120px]"
        aria-hidden
      />
      <div className="panel-raised relative w-full max-w-sm p-7 sm:p-8">
        <div className="mb-7 grid gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-volt/15 text-volt">
            <Smartphone className="size-5" aria-hidden />
          </span>
          <div>
            <h1 className="text-2xl font-semibold">Sign in or sign up</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Use your mobile number to see your bookings, history and favourites.
            </p>
          </div>
        </div>
        <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-white/5" />}>
          <LoginGate searchParams={searchParams} />
        </Suspense>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Just want to play?{" "}
          <Link href="/book" className="text-foreground underline-offset-4 hover:underline">
            Book as a guest
          </Link>
        </p>
      </div>
    </main>
  );
}

async function LoginGate({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  const raw = typeof query.next === "string" ? query.next : "";
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/account";

  if (user?.role === "CUSTOMER") redirect(next);
  if (user) redirect(user.role === "ADMIN" ? "/admin" : "/staff");

  return <LoginForm next={next} />;
}
