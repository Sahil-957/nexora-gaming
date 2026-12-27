import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { requireTeam } from "@/lib/auth/session";
import { logout } from "@/server/actions/auth";

export const metadata: Metadata = {
  title: { default: "Floor", template: "%s · Nexora Staff" },
  robots: { index: false, follow: false },
};

export const instant = false;

export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return (
    <Suspense fallback={<div className="min-h-dvh animate-pulse bg-background" />}>
      <StaffShell>{children}</StaffShell>
    </Suspense>
  );
}

async function StaffShell({ children }: { children: React.ReactNode }) {
  const user = await requireTeam();

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-40 border-b border-line bg-sidebar/95 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/staff" className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
            <span className="grid size-7 place-items-center rounded-md bg-volt text-sm text-paper">N</span>
            Nexora
            <span className="font-mono text-[0.65rem] font-normal tracking-widest text-muted-foreground">FLOOR</span>
          </Link>
          <div className="flex items-center gap-2">
            {user.role === "ADMIN" && (
              <Link href="/admin" className="hidden h-9 items-center rounded-lg px-3 text-sm text-muted-foreground hover:bg-white/5 hover:text-foreground sm:inline-flex">
                Admin dashboard
              </Link>
            )}
            <span className="hidden text-sm text-muted-foreground sm:inline">{user.name}</span>
            <form action={logout}>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm text-muted-foreground hover:text-foreground"
              >
                <LogOut className="size-4" aria-hidden />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
