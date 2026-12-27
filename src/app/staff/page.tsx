import type { Metadata } from "next";
import { CalendarDays, MonitorPlay } from "lucide-react";
import { can, requirePermission } from "@/lib/auth/session";
import { displayPhone, formatMoney } from "@/lib/format";
import { dayRange, formatDateStr, formatTime, todayStr } from "@/lib/time";
import { getGames, getSite } from "@/server/services/site";
import { getStationBoard } from "@/server/services/dashboard";
import { listBookings, type BookingView } from "@/server/services/booking-queries";
import { PageHeader, Section } from "@/components/admin/page-header";
import { EmptyState, Pill, StatusPill } from "@/components/shared/status";
import {
  BookingQuickActions,
  PaymentForm,
  ReportProblemForm,
  WalkInForm,
} from "@/components/admin/booking-controls";

export const metadata: Metadata = { title: "Floor" };
export const instant = false;

export default async function StaffPage() {
  const user = await requirePermission("sessions.manage");
  const site = await getSite();
  const tz = site.location.timezone;
  const currency = site.settings.currency;
  const today = todayStr(tz);
  const { start, end } = dayRange(today, tz);

  const [board, games, bookings] = await Promise.all([
    getStationBoard(),
    getGames(),
    // Today's bookings, plus any session still running from before midnight.
    listBookings({
      OR: [{ startAt: { gte: start, lt: end } }, { status: "IN_PROGRESS" }],
      status: { notIn: ["CANCELLED", "NO_SHOW"] },
    }),
  ]);

  const active = bookings.filter((b) => b.status === "IN_PROGRESS");
  const waiting = bookings.filter((b) => ["PENDING", "CONFIRMED", "CHECKED_IN"].includes(b.status));
  const done = bookings.filter((b) => b.status === "COMPLETED");

  return (
    <>
      <PageHeader title="Today on the floor" description={`${formatDateStr(today, true)} · ${bookings.length} booking${bookings.length === 1 ? "" : "s"} today`} />

      <section aria-label="Stations" className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {board.length === 0 ? (
          <EmptyState icon={<MonitorPlay />} title="No stations set up" description="An administrator needs to add stations first." className="col-span-full" />
        ) : (
          board.map((s) => (
            <div key={s.id} className="panel p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium">{s.name}</p>
                {s.session?.overrunning ? <Pill tone="danger">Over time</Pill> : <StatusPill status={s.state} />}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {s.session
                  ? `${s.session.customerName} · ${s.session.overrunning ? "was due" : "until"} ${formatTime(s.session.endAt, tz)}`
                  : s.state === "MAINTENANCE"
                    ? "Offline"
                    : "Free now"}
              </p>
              {s.openIssues > 0 && <p className="mt-1 text-xs text-warning">{s.openIssues} open issue{s.openIssues === 1 ? "" : "s"}</p>}
            </div>
          ))
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="grid content-start gap-6">
          <BookingGroup title="In session" bookings={active} tz={tz} currency={currency} permissions={user.permissions} canPay={can(user, "payments.record")} empty="No sessions are running." />
          <BookingGroup title="Arriving and waiting" bookings={waiting} tz={tz} currency={currency} permissions={user.permissions} canPay={can(user, "payments.record")} empty="No more bookings due today." />
          {done.length > 0 && (
            <BookingGroup title="Finished today" bookings={done} tz={tz} currency={currency} permissions={user.permissions} canPay={can(user, "payments.record")} empty="" />
          )}
        </div>

        <div className="grid content-start gap-6">
          {can(user, "walkins.create") && board.length > 0 && (
            <Section title="Register a walk-in">
              <WalkInForm
                stations={board.map((s) => ({ id: s.id, name: s.name, capacity: s.capacity, occupied: Boolean(s.session), status: s.status }))}
                games={games.map((g) => ({ id: g.id, title: g.title }))}
                returnTo="staff"
                today={today}
                className="sm:[&>div:first-of-type]:grid-cols-1"
              />
            </Section>
          )}
          {can(user, "maintenance.report") && board.length > 0 && (
            <Section title="Report a console problem">
              <ReportProblemForm stations={board.map((s) => ({ id: s.id, name: s.name }))} />
            </Section>
          )}
        </div>
      </div>
    </>
  );
}

function BookingGroup({
  title,
  bookings,
  tz,
  currency,
  permissions,
  canPay,
  empty,
}: {
  title: string;
  bookings: BookingView[];
  tz: string;
  currency: string;
  permissions: Parameters<typeof BookingQuickActions>[0]["permissions"];
  canPay: boolean;
  empty: string;
}) {
  return (
    <section aria-label={title} className="grid gap-3">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        {title}
        <span className="rounded-full bg-white/5 px-2 py-0.5 font-mono text-xs text-muted-foreground">{bookings.length}</span>
      </h2>
      {bookings.length === 0 ? (
        <p className="panel flex items-center gap-2 p-4 text-sm text-muted-foreground">
          <CalendarDays className="size-4" aria-hidden /> {empty}
        </p>
      ) : (
        <ul className="grid gap-3">
          {bookings.map((b) => (
            <li key={b.id} className="panel grid gap-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">
                    {b.customerName}
                    <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">{b.reference}</span>
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {b.station.name} · {formatTime(b.startAt, tz)} – {formatTime(b.endAt, tz)} · {b.players} player{b.players === 1 ? "" : "s"}
                    {b.game ? ` · ${b.game.title}` : ""}
                  </p>
                  {b.customerPhone && <p className="text-xs text-muted-foreground">{displayPhone(b.customerPhone)}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={b.status} />
                  {b.total !== null &&
                    (b.balance === 0 ? <Pill tone="success">Paid</Pill> : <Pill tone="warning">{formatMoney(b.balance, currency)} due</Pill>)}
                </div>
              </div>
              {b.notes && <p className="text-sm text-muted-foreground">Note: {b.notes}</p>}
              <BookingQuickActions
                compact
                booking={{ id: b.id, status: b.status, balance: b.balance, cancellationRequested: Boolean(b.cancellationRequestedAt) }}
                permissions={permissions}
              />
              {canPay && (b.total === null || (b.balance ?? 0) > 0) && (
                <details className="rounded-xl border border-line bg-white/[0.02] p-3 text-sm">
                  <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Take payment</summary>
                  <div className="mt-3">
                    <PaymentForm bookingId={b.id} suggested={b.balance} />
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
