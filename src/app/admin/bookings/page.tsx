import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, List, Plus, Search } from "lucide-react";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { BookingStatus } from "@/generated/prisma/enums";
import { requirePermission } from "@/lib/auth/session";
import { displayPhone, formatMoney, normalisePhone, titleCase } from "@/lib/format";
import { addDays, dayOfWeek, dayRange, formatDateStr, formatDateTime, formatTime, isDateStr, minutesLabel, todayStr } from "@/lib/time";
import { cn } from "@/lib/utils";
import { getSite } from "@/server/services/site";
import { listBookings, type BookingView } from "@/server/services/booking-queries";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState, Pill, StatusPill } from "@/components/shared/status";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Bookings" };
export const instant = false;

const STATUSES: BookingStatus[] = ["PENDING", "CONFIRMED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW"];
const PAGE_SIZE = 40;

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

export default async function AdminBookingsPage({ searchParams }: PageProps<"/admin/bookings">) {
  await requirePermission("bookings.view");
  const [query, site] = await Promise.all([searchParams, getSite()]);
  const tz = site.location.timezone;
  const today = todayStr(tz);

  const view = one(query.view) === "calendar" ? "calendar" : "list";
  const dateParam = one(query.date);
  const date = dateParam && isDateStr(dateParam) ? dateParam : undefined;
  const status = STATUSES.find((s) => s === one(query.status));
  const q = (one(query.q) ?? "").trim().slice(0, 60);
  const requests = one(query.requests) === "1";
  const page = Math.max(1, Number(one(query.page)) || 1);

  const link = (changes: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const merged = { view, date, status, q: q || undefined, requests: requests ? "1" : undefined, ...changes };
    for (const [key, value] of Object.entries(merged)) {
      if (value && !(key === "view" && value === "list")) params.set(key, value);
    }
    const text = params.toString();
    return text ? `/admin/bookings?${text}` : "/admin/bookings";
  };

  return (
    <>
      <PageHeader
        title="Bookings"
        description="Every booking, online and walk-in. Open one to confirm, reschedule, take payment or run the session."
        actions={
          <Link href="/admin/bookings/new" className={buttonVariants({ size: "lg" })}>
            <Plus aria-hidden /> Walk-in booking
          </Link>
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-line p-1" role="tablist" aria-label="View">
          {(
            [
              { key: "list", label: "List", icon: List },
              { key: "calendar", label: "Calendar", icon: CalendarDays },
            ] as const
          ).map((tab) => (
            <Link
              key={tab.key}
              href={link({ view: tab.key, page: undefined, date: tab.key === "calendar" ? (date ?? today) : date })}
              role="tab"
              aria-selected={view === tab.key}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm transition",
                view === tab.key ? "bg-volt/20 font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <tab.icon className="size-4" aria-hidden />
              {tab.label}
            </Link>
          ))}
        </div>
      </div>

      {view === "calendar" ? (
        <CalendarView date={date ?? today} today={today} site={site} link={link} />
      ) : (
        <ListView
          tz={tz}
          currency={site.settings.currency}
          date={date}
          status={status}
          q={q}
          requests={requests}
          page={page}
          link={link}
        />
      )}
    </>
  );
}

type LinkFn = (changes: Record<string, string | undefined>) => string;

async function ListView({
  tz,
  currency,
  date,
  status,
  q,
  requests,
  page,
  link,
}: {
  tz: string;
  currency: string;
  date?: string;
  status?: BookingStatus;
  q: string;
  requests: boolean;
  page: number;
  link: LinkFn;
}) {
  const where: Prisma.BookingWhereInput = {};
  if (date) {
    const { start, end } = dayRange(date, tz);
    where.startAt = { gte: start, lt: end };
  }
  if (status) where.status = status;
  if (requests) {
    where.cancellationRequestedAt = { not: null };
    where.status = { in: ["PENDING", "CONFIRMED"] };
  }
  if (q) {
    const phone = normalisePhone(q);
    where.OR = [
      { reference: { contains: q.toUpperCase() } },
      { customerName: { contains: q, mode: "insensitive" } },
      { customerPhone: { contains: phone ?? q.replace(/\s/g, "") } },
    ];
  }
  // With no filters, show what matters operationally: today onwards, soonest first.
  const unfiltered = !date && !status && !q && !requests;
  if (unfiltered) where.endAt = { gte: dayRange(todayStr(tz), tz).start };

  const [bookings, total] = await Promise.all([
    listBookings(where, { order: unfiltered ? "asc" : "desc", take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE }),
    db.booking.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <form action="/admin/bookings" className="panel mb-5 grid gap-3 p-4 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
        <div className="grid gap-1.5">
          <label htmlFor="q" className="text-xs text-muted-foreground">
            Search
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input id="q" name="q" defaultValue={q} placeholder="Reference, name or phone" className="field-input h-10 pl-9" />
          </div>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="date" className="text-xs text-muted-foreground">
            Date
          </label>
          <input id="date" name="date" type="date" defaultValue={date ?? ""} className="field-input h-10" />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="status" className="text-xs text-muted-foreground">
            Status
          </label>
          <select id="status" name="status" defaultValue={status ?? ""} className="field-input h-10 min-w-36">
            <option value="">Any status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === "IN_PROGRESS" ? "In session" : titleCase(s)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <button type="submit" className={buttonVariants({ size: "lg", className: "h-10" })}>
            Filter
          </button>
          {!unfiltered && (
            <Link href="/admin/bookings" className={buttonVariants({ variant: "ghost", size: "lg", className: "h-10" })}>
              Clear
            </Link>
          )}
        </div>
      </form>

      <p className="mb-3 text-sm text-muted-foreground">
        {unfiltered ? "Today and upcoming" : requests ? "Cancellation requests" : "Filtered results"} · {total} booking{total === 1 ? "" : "s"}
      </p>

      {bookings.length === 0 ? (
        <EmptyState
          icon={<CalendarDays />}
          title={unfiltered ? "No bookings yet" : "No bookings match"}
          description={unfiltered ? "Online bookings and walk-ins will appear here as they are made." : "Try a different date, status or search."}
        />
      ) : (
        <>
          {/* Cards on small screens */}
          <ul className="grid gap-3 md:hidden">
            {bookings.map((b) => (
              <li key={b.id}>
                <Link href={`/admin/bookings/${b.id}`} className="panel block p-4 transition-colors hover:border-white/20">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{b.customerName}</p>
                      <p className="font-mono text-xs text-muted-foreground">{b.reference}</p>
                    </div>
                    <StatusPill status={b.status} />
                  </div>
                  <p className="mt-3 text-sm">
                    {formatDateTime(b.startAt, tz)} · {b.station.name}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {b.players} player{b.players === 1 ? "" : "s"} · {b.durationMinutes} min · {b.total === null ? "No price" : formatMoney(b.total, currency)}
                  </p>
                  {b.cancellationRequestedAt && <Pill tone="danger" className="mt-3">Cancellation requested</Pill>}
                </Link>
              </li>
            ))}
          </ul>

          {/* Table on larger screens */}
          <div className="panel hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b border-line">
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">When</th>
                  <th className="px-4 py-3 font-medium">Station</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id} className="border-b border-line last:border-0 hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <Link href={`/admin/bookings/${b.id}`} className="font-mono font-medium underline-offset-4 hover:underline">
                        {b.reference}
                      </Link>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDateTime(b.startAt, tz)}
                      <span className="text-muted-foreground"> · {b.durationMinutes} min</span>
                    </td>
                    <td className="px-4 py-3">{b.station.name}</td>
                    <td className="px-4 py-3">
                      <p>{b.customerName}</p>
                      <p className="text-xs text-muted-foreground">{displayPhone(b.customerPhone)}</p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{titleCase(b.source)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatMoney(b.total, currency)}
                      {b.total !== null && b.balance === 0 && <span className="block text-xs text-success">Paid</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <StatusPill status={b.status} />
                        {b.cancellationRequestedAt && ["PENDING", "CONFIRMED"].includes(b.status) && <Pill tone="danger">Cancel requested</Pill>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pages > 1 && (
            <nav className="mt-5 flex items-center justify-between text-sm" aria-label="Pagination">
              {page > 1 ? (
                <Link href={link({ page: String(page - 1) })} className={buttonVariants({ variant: "outline", size: "lg" })}>
                  <ChevronLeft aria-hidden /> Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="text-muted-foreground">
                Page {page} of {pages}
              </span>
              {page < pages ? (
                <Link href={link({ page: String(page + 1) })} className={buttonVariants({ variant: "outline", size: "lg" })}>
                  Next <ChevronRight aria-hidden />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      )}
    </>
  );
}

const BLOCK_TONES: Record<string, string> = {
  PENDING: "border-warning/40 bg-warning/15 text-warning",
  CONFIRMED: "border-volt/50 bg-volt/20 text-foreground",
  CHECKED_IN: "border-signal/40 bg-signal/15 text-signal",
  IN_PROGRESS: "border-success/40 bg-success/20 text-success",
  COMPLETED: "border-line bg-white/5 text-muted-foreground",
};

/** Day timeline: one row per station, bookings placed by their real start and end times. */
async function CalendarView({
  date,
  today,
  site,
  link,
}: {
  date: string;
  today: string;
  site: Awaited<ReturnType<typeof getSite>>;
  link: LinkFn;
}) {
  const tz = site.location.timezone;
  const hours = site.hours.find((h) => h.dayOfWeek === dayOfWeek(date));
  const closed = !hours || hours.isClosed;

  const { start: dayStart, end: dayEnd } = dayRange(date, tz);
  const [stations, bookings] = await Promise.all([
    db.gamingStation.findMany({
      where: { status: { not: "DISABLED" } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, status: true },
    }),
    listBookings({
      startAt: { lt: addDaysDate(dayEnd, 1) },
      endAt: { gt: dayStart },
      status: { notIn: ["CANCELLED", "NO_SHOW"] },
    }),
  ]);

  // Window: opening hours, widened to include any booking outside them.
  let fromMin = closed ? 10 * 60 : hours.opensAt;
  let toMin = closed ? 22 * 60 : hours.closesAt;
  const minutesFromDayStart = (d: Date) => Math.round((d.getTime() - dayStart.getTime()) / 60_000);
  const dayBookings = bookings.filter((b) => {
    const s = minutesFromDayStart(b.startAt);
    return s < (closed ? 1440 : Math.max(hours.closesAt, 1440)) && minutesFromDayStart(b.endAt) > 0;
  });
  for (const b of dayBookings) {
    fromMin = Math.min(fromMin, Math.max(0, minutesFromDayStart(b.startAt)));
    toMin = Math.max(toMin, minutesFromDayStart(b.endAt));
  }
  fromMin = Math.floor(fromMin / 60) * 60;
  toMin = Math.ceil(toMin / 60) * 60;
  const span = toMin - fromMin;
  const hourMarks = Array.from({ length: span / 60 }, (_, i) => fromMin + i * 60);
  const nowMin = date === today ? minutesFromDayStart(new Date()) : null;
  const pct = (minutes: number) => `${((minutes - fromMin) / span) * 100}%`;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={link({ date: addDays(date, -1) })} className={buttonVariants({ variant: "outline", size: "icon-lg" })} aria-label="Previous day">
            <ChevronLeft />
          </Link>
          <Link href={link({ date: addDays(date, 1) })} className={buttonVariants({ variant: "outline", size: "icon-lg" })} aria-label="Next day">
            <ChevronRight />
          </Link>
          {date !== today && (
            <Link href={link({ date: today })} className={buttonVariants({ variant: "ghost", size: "lg" })}>
              Today
            </Link>
          )}
          <h2 className="ml-1 text-lg font-semibold">{formatDateStr(date, true)}</h2>
          {closed && <Pill tone="warning">Closed</Pill>}
        </div>
        <form action="/admin/bookings" className="flex items-center gap-2">
          <input type="hidden" name="view" value="calendar" />
          <label htmlFor="cal-date" className="sr-only">
            Go to date
          </label>
          <input id="cal-date" name="date" type="date" defaultValue={date} className="field-input h-9 w-40" />
          <button type="submit" className={buttonVariants({ variant: "outline", size: "lg" })}>
            Go
          </button>
        </form>
      </div>

      {stations.length === 0 ? (
        <EmptyState icon={<CalendarDays />} title="No stations yet" description="Add stations to see the day's schedule." />
      ) : (
        <div className="panel overflow-x-auto">
          <div className="min-w-[52rem]">
            <div className="flex border-b border-line text-xs text-muted-foreground">
              <div className="w-36 shrink-0 px-4 py-2.5">Station</div>
              <div className="relative h-9 flex-1">
                {hourMarks.map((m) => (
                  <span key={m} className="absolute top-2.5 -translate-x-1/2 whitespace-nowrap first:translate-x-0" style={{ left: pct(m) }}>
                    {minutesLabel(m).replace(":00", "")}
                  </span>
                ))}
              </div>
            </div>
            {stations.map((station) => (
              <div key={station.id} className="flex border-b border-line last:border-0">
                <div className="w-36 shrink-0 px-4 py-4">
                  <p className="truncate text-sm font-medium">{station.name}</p>
                  {station.status === "MAINTENANCE" && <p className="text-xs text-warning">Maintenance</p>}
                </div>
                <div className="relative h-16 flex-1">
                  {hourMarks.map((m) => (
                    <span key={m} className="absolute inset-y-0 w-px bg-line" style={{ left: pct(m) }} aria-hidden />
                  ))}
                  {nowMin !== null && nowMin > fromMin && nowMin < toMin && (
                    <span className="absolute inset-y-0 z-10 w-0.5 bg-volt" style={{ left: pct(nowMin) }} aria-label="Now" />
                  )}
                  {dayBookings
                    .filter((b) => b.station.id === station.id)
                    .map((b) => (
                      <CalendarBlock key={b.id} booking={b} tz={tz} left={pct(Math.max(fromMin, minutesFromDayStart(b.startAt)))} width={`${((Math.min(toMin, minutesFromDayStart(b.endAt)) - Math.max(fromMin, minutesFromDayStart(b.startAt))) / span) * 100}%`} />
                    ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        {dayBookings.length} booking{dayBookings.length === 1 ? "" : "s"} on this day. Cancelled and no-show bookings are hidden. Select a block to manage it.
      </p>
    </>
  );
}

function CalendarBlock({ booking: b, tz, left, width }: { booking: BookingView; tz: string; left: string; width: string }) {
  return (
    <Link
      href={`/admin/bookings/${b.id}`}
      title={`${b.reference} · ${b.customerName} · ${formatTime(b.startAt, tz)}–${formatTime(b.endAt, tz)}`}
      className={cn(
        "absolute inset-y-2 z-[5] overflow-hidden rounded-lg border px-2 py-1 text-xs leading-tight transition hover:brightness-125",
        BLOCK_TONES[b.status] ?? BLOCK_TONES.COMPLETED,
      )}
      style={{ left, width }}
    >
      <span className="block truncate font-medium">{b.customerName}</span>
      <span className="block truncate opacity-80">
        {formatTime(b.startAt, tz)}–{formatTime(b.endAt, tz)}
      </span>
    </Link>
  );
}

function addDaysDate(date: Date, days: number) {
  return new Date(date.getTime() + days * 86_400_000);
}

