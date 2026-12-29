"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  CalendarDays,
  Gamepad2,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareQuote,
  MonitorPlay,
  Settings,
  Tags,
  Trophy,
  Users,
  X,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { PermissionKey } from "@/lib/auth/permissions";

type NavItem = { href: string; label: string; icon: React.ElementType; permission: PermissionKey; exact?: boolean };

const NAV: NavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, permission: "dashboard.view", exact: true },
  { href: "/admin/bookings", label: "Bookings", icon: CalendarDays, permission: "bookings.view" },
  { href: "/admin/stations", label: "Stations", icon: MonitorPlay, permission: "stations.manage" },
  { href: "/admin/games", label: "Games", icon: Gamepad2, permission: "games.manage" },
  { href: "/admin/tournaments", label: "Tournaments", icon: Trophy, permission: "games.manage" },
  { href: "/admin/pricing", label: "Pricing & offers", icon: Tags, permission: "pricing.manage" },
  { href: "/admin/customers", label: "Customers", icon: Users, permission: "customers.view" },
  { href: "/admin/reports", label: "Reports", icon: BarChart3, permission: "reports.view" },
  { href: "/admin/content", label: "Reviews & messages", icon: MessageSquareQuote, permission: "settings.manage" },
  { href: "/admin/settings", label: "Settings", icon: Settings, permission: "settings.manage" },
  { href: "/staff", label: "Floor view", icon: Zap, permission: "sessions.manage" },
];

export function AdminNav({
  permissions,
  userName,
  roleName,
  logoutAction,
}: {
  permissions: PermissionKey[];
  userName: string;
  roleName: string;
  logoutAction: () => Promise<void>;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((item) => permissions.includes(item.permission));

  const links = (
    <nav className="grid gap-0.5" aria-label="Admin">
      {items.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
              active
                ? "bg-volt/15 font-medium text-foreground"
                : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
            )}
          >
            <item.icon className={cn("size-4", active && "text-volt")} aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="mt-auto grid gap-3 border-t border-line pt-4">
      <div className="px-3">
        <p className="truncate text-sm font-medium">{userName || "Team member"}</p>
        <p className="text-xs text-muted-foreground">{roleName}</p>
      </div>
      <form action={logoutAction}>
        <button
          type="submit"
          className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
        >
          <LogOut className="size-4" aria-hidden />
          Sign out
        </button>
      </form>
    </div>
  );

  const brand = (
    <Link href="/admin" className="flex items-center gap-2 px-3 font-heading text-lg font-semibold tracking-tight">
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny static brand asset */}
      <img src="/brand/nexora-logo.jpg" alt="" width={150} height={150} className="size-8 rounded-full border border-white/20 object-cover" />
      Nexora <span className="font-mono text-[0.65rem] font-normal tracking-widest text-muted-foreground">ADMIN</span>
    </Link>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 border-r border-line bg-sidebar p-4 lg:flex">
        {brand}
        {links}
        {footer}
      </aside>

      {/* Mobile top bar + drawer */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-sidebar/95 px-4 backdrop-blur lg:hidden">
        {brand}
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label={open ? "Close menu" : "Open menu"}
          className="grid size-10 place-items-center rounded-lg border border-line"
        >
          {open ? <X className="size-4" /> : <Menu className="size-4" />}
        </button>
      </header>
      {open && (
        <div className="fixed inset-x-0 top-14 bottom-0 z-30 flex flex-col gap-6 overflow-y-auto bg-sidebar p-4 lg:hidden">
          {links}
          {footer}
        </div>
      )}
    </>
  );
}
