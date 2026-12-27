import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { requireTeam } from "@/lib/auth/session";
import { logout } from "@/server/actions/auth";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Nexora Admin" },
  robots: { index: false, follow: false },
};

// Admin pages are per-user and always read live data, so they render at request time.
export const instant = false;

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

async function AdminShell({ children }: { children: React.ReactNode }) {
  const user = await requireTeam();
  // Staff have their own, simpler workspace.
  if (user.role !== "ADMIN") redirect("/staff");

  return (
    <div className="flex min-h-dvh flex-col bg-background lg:flex-row">
      <AdminNav
        permissions={user.permissions}
        userName={user.name}
        roleName="Administrator"
        logoutAction={logout}
      />
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">{children}</div>
      </main>
    </div>
  );
}

function AdminSkeleton() {
  return (
    <div className="flex min-h-dvh bg-background">
      <div className="hidden w-64 shrink-0 border-r border-line bg-sidebar lg:block" />
      <div className="flex-1 p-6 lg:p-10">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-white/5" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      </div>
    </div>
  );
}
