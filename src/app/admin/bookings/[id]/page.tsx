import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { can, requirePermission } from "@/lib/auth/session";
import { displayPhone, formatMoney, titleCase } from "@/lib/format";
import { durationLabel, formatDate, formatDateTime, formatTime, localParts, minutesToInput } from "@/lib/time";
import { getSite } from "@/server/services/site";
import { getBookingById } from "@/server/services/booking-queries";
import { PageHeader, Section } from "@/components/admin/page-header";
import { Pill, StatusPill } from "@/components/shared/status";
import {
  BookingQuickActions,
  CancelBookingForm,
  PaymentForm,
  RescheduleForm,
} from "@/components/admin/booking-controls";

export const metadata: Metadata = { title: "Booking" };
export const instant = false;

const EVENT_LABELS: Record<string, string> = {
  "booking.create": "Booking created",
  "booking.confirm": "Confirmed",
  "booking.cancel": "Cancelled",
  "booking.cancel_request": "Customer asked to cancel",
  "booking.cancel_request_declined": "Cancellation request declined",
  "booking.no_show": "Marked as no-show",
  "booking.check_in": "Customer checked in",
  "booking.reschedule": "Rescheduled",
  "session.start": "Session started",
  "session.extend": "Session extended",
  "session.end": "Session ended",
};

export default async function AdminBookingDetailPage({ params }: PageProps<"/admin/bookings/[id]">) {
  const user = await requirePermission("bookings.view");
  const [{ id }, site] = await Promise.all([params, getSite()]);
  const booking = await getBookingById(id);
  if (!booking) notFound();

  const tz = site.location.timezone;
  const currency = site.settings.currency;

  const [events, stations, customer] = await Promise.all([
    db.auditLog.findMany({
      where: { entityType: "Booking", entityId: booking.id },
      orderBy: { createdAt: "asc" },
      include: { actor: { select: { profile: { select: { fullName: true } }, role: { select: { key: true } } } } },
    }),
    db.gamingStation.findMany({
      where: { status: "AVAILABLE" },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    booking.userId
      ? db.user.findUnique({
          where: { id: booking.userId },
          select: { id: true, _count: { select: { bookings: true } } },
        })
      : null,
  ]);

  const start = localParts(booking.startAt, tz);
  const canManage = can(user, "bookings.manage");
  const canPay = can(user, "payments.record");
  const cancellable = ["PENDING", "CONFIRMED", "CHECKED_IN"].includes(booking.status);
  const reschedulable = cancellable;
  const stationOptions = stations.some((s) => s.id === booking.station.id)
    ? stations
    : [{ id: booking.station.id, name: booking.station.name }, ...stations];

  return (
    <>
      <PageHeader
        title={booking.reference}
        description={`${booking.customerName} · ${booking.station.name} · ${formatDateTime(booking.startAt, tz)}`}
        back={{ href: "/admin/bookings", label: "Bookings" }}
        actions={
          <div className="flex flex-wrap gap-2">
            <StatusPill status={booking.status} />
            <Pill>{titleCase(booking.source)}</Pill>
          </div>
        }
      />

      {booking.cancellationRequestedAt && cancellable && (
        <div className="mb-6 rounded-2xl border border-destructive/30 bg-destructive/[0.07] p-4 text-sm">
          <p className="font-medium text-destructive">The customer asked to cancel this booking</p>
          <p className="mt-1 text-muted-foreground">
            Requested {formatDateTime(booking.cancellationRequestedAt, tz)}
            {booking.cancellationRequestNote ? ` — “${booking.cancellationRequestNote}”` : ""}. Cancel it below, or decline the request.
          </p>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="grid content-start gap-6 xl:col-span-2">
          <Section title="Session">
            <dl className="grid gap-5 sm:grid-cols-3">
              <Item label="Station" value={booking.station.name} />
              <Item label="Date" value={formatDate(booking.startAt, tz)} />
              <Item label="Time" value={`${formatTime(booking.startAt, tz)} – ${formatTime(booking.endAt, tz)}`} />
              <Item label="Length" value={durationLabel(booking.durationMinutes)} />
              <Item label="Players" value={String(booking.players)} />
              <Item label="Game" value={booking.game?.title ?? "Not specified"} />
              {booking.checkedInAt && <Item label="Checked in" value={formatTime(booking.checkedInAt, tz)} />}
              {booking.actualStartAt && <Item label="Started" value={formatTime(booking.actualStartAt, tz)} />}
              {booking.actualEndAt && <Item label="Ended" value={formatTime(booking.actualEndAt, tz)} />}
            </dl>
            {booking.notes && (
              <p className="mt-5 rounded-xl border border-line bg-white/[0.02] p-3 text-sm">
                <span className="text-muted-foreground">Customer note: </span>
                {booking.notes}
              </p>
            )}
            {booking.cancelReason && (
              <p className="mt-5 text-sm text-destructive">Cancellation reason: {booking.cancelReason}</p>
            )}
          </Section>

          <Section title="Actions" description="Buttons change with the booking's status.">
            <BookingQuickActions
              booking={{
                id: booking.id,
                status: booking.status,
                balance: booking.balance,
                cancellationRequested: Boolean(booking.cancellationRequestedAt),
              }}
              permissions={user.permissions}
            />
          </Section>

          {canManage && reschedulable && (
            <Section title="Reschedule" description="Move to another time or station. The price is recalculated at the new station's rate.">
              <RescheduleForm
                bookingId={booking.id}
                stations={stationOptions}
                current={{
                  stationId: booking.station.id,
                  date: start.dateStr,
                  time: minutesToInput(start.minutes),
                  durationMinutes: booking.durationMinutes,
                }}
              />
            </Section>
          )}

          <Section title="Activity">
            {events.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity recorded.</p>
            ) : (
              <ol className="grid gap-3">
                {events.map((event) => {
                  const actorName = event.actor?.profile?.fullName;
                  const actorRole = event.actor?.role.key;
                  return (
                    <li key={event.id} className="flex items-start gap-3 text-sm">
                      <span className="mt-1.5 size-2 shrink-0 rounded-full bg-volt" aria-hidden />
                      <div>
                        <p className="font-medium">{EVENT_LABELS[event.action] ?? event.action}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateTime(event.createdAt, tz)}
                          {actorName ? ` · ${actorName}${actorRole && actorRole !== "CUSTOMER" ? ` (${titleCase(actorRole)})` : ""}` : event.actor ? " · Customer" : ""}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </Section>
        </div>

        <div className="grid content-start gap-6">
          <Section title="Customer">
            <dl className="grid gap-4">
              <Item label="Name" value={booking.customerName} />
              <div>
                <dt className="text-xs text-muted-foreground">Phone</dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-2 font-medium">
                  {booking.customerPhone ? (
                    <a href={`tel:${booking.customerPhone}`} className="underline-offset-4 hover:underline">
                      {displayPhone(booking.customerPhone)}
                    </a>
                  ) : (
                    "Not provided"
                  )}
                  {booking.customerPhone && (booking.phoneVerified ? <Pill tone="success">Verified</Pill> : <Pill>Unverified</Pill>)}
                </dd>
              </div>
              {booking.customerEmail && <Item label="Email" value={booking.customerEmail} />}
            </dl>
            {customer && can(user, "customers.view") && (
              <Link href={`/admin/customers/${customer.id}`} className="mt-4 inline-block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                Registered customer · {customer._count.bookings} booking{customer._count.bookings === 1 ? "" : "s"} →
              </Link>
            )}
          </Section>

          <Section title="Payment">
            {booking.total === null ? (
              <p className="mb-4 text-sm text-muted-foreground">
                No price was set for this station when the booking was made. Record whatever is charged at the counter.
              </p>
            ) : (
              <dl className="mb-4 grid gap-2 text-sm">
                <Row label={`${formatMoney(booking.hourlyRate, currency)}/hour × ${durationLabel(booking.durationMinutes)}`} value={formatMoney(booking.subtotal, currency)} />
                {booking.discount > 0 && <Row label="Discount" value={`− ${formatMoney(booking.discount, currency)}`} />}
                <Row label="Total" value={formatMoney(booking.total, currency)} strong />
                <Row label="Paid" value={formatMoney(booking.paid, currency)} />
                <Row label="Balance due" value={formatMoney(booking.balance, currency)} strong />
              </dl>
            )}
            {booking.payments.length > 0 && (
              <ul className="mb-4 divide-y divide-line border-y border-line text-sm">
                {booking.payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span>
                      {titleCase(p.method)}
                      <span className="block text-xs text-muted-foreground">
                        {p.paidAt ? formatDateTime(p.paidAt, tz) : "—"}
                        {p.note ? ` · ${p.note}` : ""}
                      </span>
                    </span>
                    <span className="tabular-nums">{formatMoney(p.amount, currency)}</span>
                  </li>
                ))}
              </ul>
            )}
            {canPay && booking.status !== "CANCELLED" && <PaymentForm bookingId={booking.id} suggested={booking.balance} />}
            <p className="mt-4 text-xs text-muted-foreground">
              Payments are recorded by hand. Online payment through Razorpay is not connected yet.
            </p>
          </Section>

          {canManage && cancellable && (
            <Section title="Cancel booking">
              <CancelBookingForm bookingId={booking.id} />
            </Section>
          )}
        </div>
      </div>
    </>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${strong ? "font-medium" : ""}`}>
      <dt className={strong ? "" : "text-muted-foreground"}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
