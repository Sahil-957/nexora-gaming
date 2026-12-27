import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CalendarPlus, CheckCircle2, Clock, MapPin, MonitorPlay, Users } from "lucide-react";
import { formatMoney, maskPhone } from "@/lib/format";
import { durationLabel, formatDate, formatTime } from "@/lib/time";
import { getSite } from "@/server/services/site";
import { getBookingByReference } from "@/server/services/booking-queries";
import { StatusPill } from "@/components/shared/status";

export const metadata: Metadata = {
  title: "Your booking",
  robots: { index: false, follow: false },
};

export default function BookingConfirmationPage({ params, searchParams }: PageProps<"/booking/[reference]">) {
  return (
    <main className="relative flex-1">
      <div className="bg-grid mask-fade-b pointer-events-none absolute inset-x-0 top-0 h-80" aria-hidden />
      <div className="container-x relative py-10 sm:py-16">
        <Suspense fallback={<div className="mx-auto h-[32rem] max-w-xl animate-pulse rounded-3xl bg-white/5" />}>
          <Ticket params={params} searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Ticket({ params, searchParams }: PageProps<"/booking/[reference]">) {
  const [{ reference }, query, site] = await Promise.all([params, searchParams, getSite()]);
  if (!/^NX-[0-9A-Z]{6}$/.test(reference)) notFound();

  const booking = await getBookingByReference(reference);
  if (!booking) notFound();

  const tz = site.location.timezone;
  const { settings, location } = site;
  const isNew = query.new === "1";
  const cancelled = booking.status === "CANCELLED" || booking.status === "NO_SHOW";
  const pending = booking.status === "PENDING";
  const address = [location.addressLine, location.area, location.city].filter(Boolean).join(", ");

  return (
    <div className="mx-auto grid max-w-xl gap-6">
      {isNew && !cancelled && (
        <div className="grid justify-items-center gap-3 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-success/15 text-success">
            <CheckCircle2 className="size-7" aria-hidden />
          </span>
          <h1 className="display text-3xl sm:text-4xl">
            {pending ? "Booking received" : "You are booked in."}
          </h1>
          <p className="max-w-md text-muted-foreground">
            {pending
              ? "The venue will confirm your slot shortly. Keep your reference handy."
              : "Show this reference at the counter when you arrive. See you at the venue."}
          </p>
        </div>
      )}

      <article className="panel-raised overflow-hidden" aria-label={`Booking ${booking.reference}`}>
        <header className="flex items-start justify-between gap-4 border-b border-dashed border-line p-6">
          <div>
            <p className="eyebrow mb-2">Booking reference</p>
            <p className="font-mono text-3xl font-semibold tracking-[0.12em]">{booking.reference}</p>
          </div>
          <StatusPill status={booking.status} />
        </header>

        <dl className="grid gap-5 p-6 sm:grid-cols-2">
          <Detail icon={<MonitorPlay />} label="Station" value={booking.station.name} />
          <Detail icon={<Users />} label="Players" value={String(booking.players)} />
          <Detail icon={<Clock />} label="Date" value={formatDate(booking.startAt, tz)} />
          <Detail
            icon={<Clock />}
            label="Time"
            value={`${formatTime(booking.startAt, tz)} – ${formatTime(booking.endAt, tz)} (${durationLabel(booking.durationMinutes)})`}
          />
          {booking.game && <Detail icon={<MonitorPlay />} label="Game" value={booking.game.title} />}
          <Detail icon={<Users />} label="Booked for" value={`${booking.customerName.split(" ")[0]} · ${maskPhone(booking.customerPhone)}`} />
        </dl>

        <footer className="grid gap-2 border-t border-dashed border-line p-6">
          {booking.total === null ? (
            <p className="text-sm text-muted-foreground">The price for this session is confirmed at the venue.</p>
          ) : (
            <>
              {booking.discount > 0 && (
                <div className="flex justify-between text-sm text-success">
                  <span>Discount</span>
                  <span>− {formatMoney(booking.discount, settings.currency)}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-muted-foreground">Total</span>
                <span className="font-heading text-2xl font-semibold">{formatMoney(booking.total, settings.currency)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {booking.paid > 0
                  ? `${formatMoney(booking.paid, settings.currency)} paid · ${formatMoney(booking.balance, settings.currency)} due`
                  : "Pay at the venue."}
              </p>
            </>
          )}
          {cancelled && booking.cancelReason && (
            <p className="mt-2 text-sm text-destructive">Reason: {booking.cancelReason}</p>
          )}
        </footer>
      </article>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {!cancelled && (
          <a href={`/api/bookings/${booking.reference}/calendar`} className="btn btn-ghost">
            <CalendarPlus className="size-4" aria-hidden /> Add to calendar
          </a>
        )}
        {settings.googleMapsUrl && (
          <a href={settings.googleMapsUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
            <MapPin className="size-4" aria-hidden /> Directions
          </a>
        )}
        <Link href="/account" className="btn btn-ghost">
          My bookings
        </Link>
      </div>

      {address && (
        <p className="text-center text-sm text-muted-foreground">
          {settings.businessName} · {address}
        </p>
      )}
      <p className="text-center text-xs text-muted-foreground">
        Need to change or cancel? Sign in with the same mobile number to manage this booking
        {settings.phone ? `, or call ${settings.phone}` : ""}.
      </p>
    </div>
  );
}

function Detail({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 text-volt [&_svg]:size-4" aria-hidden>
        {icon}
      </span>
      <div>
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="font-medium">{value}</dd>
      </div>
    </div>
  );
}
