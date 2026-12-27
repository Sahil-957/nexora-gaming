import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  IndianRupee,
  MonitorPlay,
  PlayCircle,
  Plus,
  Receipt,
} from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { formatMoney, titleCase } from "@/lib/format";
import { formatDateTime, formatTime, todayStr, formatDateStr } from "@/lib/time";
import { getSite, getStations } from "@/server/services/site";
import { getOverview } from "@/server/services/dashboard";
import { PageHeader, Section } from "@/components/admin/page-header";
import { EmptyState, Pill, StatusPill } from "@/components/shared/status";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Overview" };
export const instant = false;

export default async function AdminOverviewPage() {
  await requirePermission("dashboard.view");
  const site = await getSite();
  const tz = site.location.timezone;
  const currency = site.settings.currency;
  const [overview, stations] = await Promise.all([getOverview(tz), getStations()]);

  // Honest setup reminders, derived from what is actually missing.
  const todo: { label: string; href: string }[] = [];
  if (stations.length === 0) todo.push({ label: "Add your gaming stations", href: "/admin/stations" });
  else if (stations.some((s) => s.hourlyRate === null)) {
    todo.push({ label: "Set hourly rates for every station", href: "/admin/stations" });
  }
  if (!site.settings.phone) todo.push({ label: "Add the venue phone number", href: "/admin/settings" });
  if (!site.location.addressLine) todo.push({ label: "Add the street address and review opening hours", href: "/admin/settings" });

  const stats = [
    { label: "Today's bookings", value: String(overview.bookingsToday), icon: CalendarDays, href: `/admin/bookings?date=${todayStr(tz)}` },
    { label: "Today's revenue", value: formatMoney(overview.revenueToday, currency), hint: `${overview.paymentsToday} payment${overview.paymentsToday === 1 ? "" : "s"} recorded`, icon: IndianRupee },
    { label: "Active sessions", value: String(overview.activeSessions), icon: PlayCircle, href: "/staff" },
    {
      label: "Stations free",
      value: `${overview.availableStations} / ${overview.board.length}`,
      hint: `${overview.occupiedStations} occupied · ${overview.maintenanceStations} in maintenance`,
      icon: MonitorPlay,
      href: "/admin/stations",
    },
  ];

  return (
    <>
      <PageHeader
        title="Overview"
        description={`${formatDateStr(todayStr(tz), true)} · live from the booking database`}
        actions={
          <Link href="/admin/bookings/new" className={buttonVariants({ size: "lg" })}>
            <Plus aria-hidden /> Walk-in booking
          </Link>
        }
      />

      {(todo.length > 0 || overview.pendingCount > 0 || overview.cancellationRequests > 0 || overview.openMessages > 0) && (
        <div className="mb-6 grid gap-3">
          {todo.length > 0 && (
            <div className="flex flex-col gap-3 rounded-2xl border border-warning/25 bg-warning/[0.06] p-4 sm:flex-row sm:items-start">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
              <div className="grid gap-2 text-sm">
                <p className="font-medium">Finish setting up before going live</p>
                <ul className="grid gap-1">
                  {todo.map((item) => (
                    <li key={item.label}>
                      <Link href={item.href} className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                        {item.label} →
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {overview.pendingCount > 0 && (
              <Link href="/admin/bookings?status=PENDING">
                <Pill tone="warning">{overview.pendingCount} booking{overview.pendingCount === 1 ? "" : "s"} awaiting confirmation</Pill>
              </Link>
            )}
            {overview.cancellationRequests > 0 && (
              <Link href="/admin/bookings?requests=1">
                <Pill tone="danger">{overview.cancellationRequests} cancellation request{overview.cancellationRequests === 1 ? "" : "s"}</Pill>
              </Link>
            )}
            {overview.openMessages > 0 && (
              <Link href="/admin/content">
                <Pill tone="volt">{overview.openMessages} new message{overview.openMessages === 1 ? "" : "s"}</Pill>
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const body = (
            <div className="panel h-full p-5 transition-colors hover:border-white/20">
              <div className="flex items-center justify-between text-muted-foreground">
                <p className="text-sm">{stat.label}</p>
                <stat.icon className="size-4" aria-hidden />
              </div>
              <p className="mt-3 font-heading text-3xl font-semibold tracking-tight tabular-nums">{stat.value}</p>
              {stat.hint && <p className="mt-1 text-xs text-muted-foreground">{stat.hint}</p>}
            </div>
          );
          return stat.href ? (
            <Link key={stat.label} href={stat.href}>
              {body}
            </Link>
          ) : (
            <div key={stat.label}>{body}</div>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Section title="Stations right now" className="xl:col-span-1" actions={<Link href="/staff" className="text-sm text-muted-foreground hover:text-foreground">Floor view →</Link>}>
          {overview.board.length === 0 ? (
            <EmptyState icon={<MonitorPlay />} title="No stations yet" description="Add stations to start taking bookings." action={<Link href="/admin/stations" className={buttonVariants({ variant: "outline", size: "lg" })}>Add a station</Link>} className="py-8" />
          ) : (
            <ul className="grid gap-2">
              {overview.board.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{s.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {s.session
                        ? `${s.session.customerName} · ${s.session.overrunning ? "over time since" : "until"} ${formatTime(s.session.endAt, tz)}`
                        : s.state === "MAINTENANCE"
                          ? "Offline for maintenance"
                          : "Free"}
                    </p>
                  </div>
                  {s.session?.overrunning ? <Pill tone="danger">Over time</Pill> : <StatusPill status={s.state} />}
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section
          title="Upcoming bookings"
          className="xl:col-span-2"
          actions={<Link href="/admin/bookings" className="text-sm text-muted-foreground hover:text-foreground">All bookings →</Link>}
        >
          {overview.upcoming.length === 0 ? (
            <EmptyState icon={<CalendarDays />} title="No upcoming bookings" description="New online bookings and scheduled walk-ins will appear here." className="py-8" />
          ) : (
            <div className="-mx-2 overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <tbody>
                  {overview.upcoming.map((b) => (
                    <tr key={b.id} className="border-b border-line last:border-0">
                      <td className="px-2 py-3">
                        <Link href={`/admin/bookings/${b.id}`} className="font-mono text-xs underline-offset-4 hover:underline">
                          {b.reference}
                        </Link>
                      </td>
                      <td className="px-2 py-3 whitespace-nowrap">{formatDateTime(b.startAt, tz)}</td>
                      <td className="px-2 py-3">{b.station.name}</td>
                      <td className="px-2 py-3">{b.customerName}</td>
                      <td className="px-2 py-3 text-right">
                        <StatusPill status={b.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>

      <Section title="Recent transactions" className="mt-6">
        {overview.recentPayments.length === 0 ? (
          <EmptyState icon={<Receipt />} title="No payments recorded yet" description="Payments recorded against bookings at the counter will be listed here." className="py-8" />
        ) : (
          <ul className="divide-y divide-line">
            {overview.recentPayments.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{p.booking.customerName}</p>
                  <p className="text-xs text-muted-foreground">
                    <Link href={`/admin/bookings/${p.booking.id}`} className="font-mono underline-offset-4 hover:underline">
                      {p.booking.reference}
                    </Link>{" "}
                    · {titleCase(p.method)}
                    {p.paidAt ? ` · ${formatDateTime(p.paidAt, tz)}` : ""}
                  </p>
                </div>
                <p className="font-medium tabular-nums">{formatMoney(p.amount, currency)}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
