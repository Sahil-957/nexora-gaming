import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";
import { CalendarX2 } from "lucide-react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { addDays, dayOfWeek, todayStr } from "@/lib/time";
import { getGames, getSite, getStations } from "@/server/services/site";
import { durationOptions } from "@/server/services/availability";
import { EmptyState } from "@/components/shared/status";
import { BookingWizard } from "./booking-wizard";

export const metadata: Metadata = {
  title: "Book a session",
  description: "Pick a station, choose a time and confirm your gaming session at Nexora Gaming.",
};

export default function BookPage({ searchParams }: PageProps<"/book">) {
  return (
    <main className="relative flex-1">
      <div className="bg-grid mask-fade-b pointer-events-none absolute inset-x-0 top-0 h-80" aria-hidden />
      <div className="container-x relative py-10 sm:py-14">
        <div className="mb-8 grid gap-3 sm:mb-10">
          <p className="eyebrow">Book a session</p>
          <h1 className="display text-4xl sm:text-5xl">Lock in your station.</h1>
          <p className="max-w-xl text-muted-foreground">
            Live availability, straight from the venue&apos;s schedule. Choose a station, pick a time
            and you are set.
          </p>
        </div>
        <Suspense fallback={<WizardSkeleton />}>
          <WizardLoader searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function WizardLoader({ searchParams }: Pick<PageProps<"/book">, "searchParams">) {
  // The bookable dates depend on "today", so this part always renders at request time.
  await io();
  const [site, stations, games, user, query] = await Promise.all([
    getSite(),
    getStations(),
    getGames(),
    getCurrentUser(),
    searchParams,
  ]);

  if (!site.settings.onlineBookingEnabled) {
    return (
      <EmptyState
        icon={<CalendarX2 />}
        title="Online booking is paused"
        description="The venue is not taking online bookings right now. Please get in touch to reserve a station."
        action={<Link href="/contact" className="btn btn-ghost">Contact the venue</Link>}
      />
    );
  }

  const bookable = stations.filter((s) => s.isBookableOnline);
  if (bookable.length === 0) {
    return (
      <EmptyState
        icon={<CalendarX2 />}
        title="Stations are being set up"
        description="There are no stations open for online booking yet. Please check back soon or contact the venue."
        action={<Link href="/contact" className="btn btn-ghost">Contact the venue</Link>}
      />
    );
  }

  const today = todayStr(site.location.timezone);
  const closedDays = new Set(site.hours.filter((h) => h.isClosed).map((h) => h.dayOfWeek));
  const dates = Array.from({ length: site.settings.maxAdvanceDays + 1 }, (_, i) => {
    const date = addDays(today, i);
    return { date, closed: closedDays.has(dayOfWeek(date)) };
  });

  const stationParam = typeof query.station === "string" ? query.station : undefined;
  const gameParam = typeof query.game === "string" ? query.game : undefined;
  const initialStation = bookable.find((s) => s.slug === stationParam && s.status === "AVAILABLE");
  const customer = user?.role === "CUSTOMER" ? user : null;

  // A time tapped on the home page arrives as ?date=&duration=&start=. Anything
  // that is not a real option is ignored and the visitor chooses again here.
  const durations = durationOptions(site);
  const dateParam = typeof query.date === "string" ? query.date : undefined;
  const initialDate = dates.find((d) => d.date === dateParam && !d.closed)?.date ?? null;
  const durationParam = Number(typeof query.duration === "string" ? query.duration : NaN);
  const initialDuration = durations.includes(durationParam) ? durationParam : null;
  const startParam = Number(typeof query.start === "string" ? query.start : NaN);
  const initialSlot =
    initialStation && initialDate && initialDuration && Number.isInteger(startParam) && startParam >= 0 && startParam < 2880
      ? startParam
      : null;

  // The group size chosen on the home page, kept within what the station seats.
  const playersParam = Number(typeof query.players === "string" ? query.players : NaN);
  const initialPlayers =
    initialStation && Number.isInteger(playersParam) && playersParam >= 1 ? Math.min(playersParam, initialStation.capacity) : null;

  return (
    <BookingWizard
      stations={bookable}
      games={games.map((g) => ({ id: g.id, title: g.title }))}
      dates={dates}
      durations={durations}
      currency={site.settings.currency}
      requireOtp={site.settings.requireOtpForGuests}
      customer={customer ? { name: customer.name, phone: customer.phone ?? "", email: customer.email ?? "" } : null}
      initialStationId={initialStation?.id ?? null}
      initialDate={initialDate}
      initialDuration={initialDuration}
      initialSlot={initialSlot}
      initialPlayers={initialPlayers}
      initialGameId={games.some((g) => g.id === gameParam) ? gameParam! : null}
    />
  );
}

function WizardSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]" aria-busy="true" aria-label="Loading booking">
      <div className="grid gap-4">
        <div className="h-12 animate-pulse rounded-xl bg-surface-2" />
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-40 animate-pulse rounded-2xl bg-surface-2" />
          ))}
        </div>
      </div>
      <div className="hidden h-80 animate-pulse rounded-2xl bg-surface-2 lg:block" />
    </div>
  );
}
