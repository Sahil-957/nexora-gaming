import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarClock, Gamepad2, History, LogOut, Receipt } from "lucide-react";
import { db } from "@/lib/db";
import { requireCustomer } from "@/lib/auth/session";
import { displayPhone, formatMoney, titleCase } from "@/lib/format";
import { durationLabel, formatDate, formatDateTime, formatTime } from "@/lib/time";
import { logout } from "@/server/actions/auth";
import { getSite } from "@/server/services/site";
import { listBookings, ownedBy, type BookingView } from "@/server/services/booking-queries";
import { EmptyState, StatusPill } from "@/components/shared/status";
import { GameCover } from "@/components/site/game-cover";
import { FavouriteButton } from "@/components/account/favourite-button";
import { CancelRequest, ProfileForm } from "./account-forms";

export const metadata: Metadata = {
  title: "My account",
  robots: { index: false, follow: false },
};

export const instant = false;

export default function AccountPage() {
  return (
    <main className="flex-1">
      <div className="container-x py-10 sm:py-14">
        <Suspense fallback={<AccountSkeleton />}>
          <Account />
        </Suspense>
      </div>
    </main>
  );
}

async function Account() {
  const user = await requireCustomer("/account");
  const site = await getSite();
  const tz = site.location.timezone;
  const currency = site.settings.currency;
  const now = new Date();

  const [bookings, favourites] = await Promise.all([
    listBookings(ownedBy(user), { order: "desc", take: 100 }),
    db.favouriteGame.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: { game: { include: { category: { select: { name: true } } } } },
    }),
  ]);

  const upcoming = bookings
    .filter((b) => ["PENDING", "CONFIRMED", "CHECKED_IN", "IN_PROGRESS"].includes(b.status) && b.endAt > now)
    .reverse();
  const upcomingIds = new Set(upcoming.map((b) => b.id));
  const history = bookings.filter((b) => !upcomingIds.has(b.id));
  const payments = bookings
    .flatMap((b) => b.payments.map((p) => ({ ...p, reference: b.reference })))
    .sort((a, b) => (b.paidAt?.getTime() ?? 0) - (a.paidAt?.getTime() ?? 0));

  return (
    <div className="grid gap-10">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <p className="eyebrow">My account</p>
          <h1 className="display text-3xl sm:text-4xl">
            {user.name ? `Hi, ${user.name.split(" ")[0]}.` : "Welcome back."}
          </h1>
          <p className="text-sm text-muted-foreground">{displayPhone(user.phone)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/book" className="btn btn-primary">
            Book a session
          </Link>
          <form action={logout}>
            <button type="submit" className="btn btn-ghost">
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </form>
        </div>
      </header>

      <section aria-labelledby="upcoming" className="grid gap-4">
        <SectionTitle id="upcoming" icon={<CalendarClock />} title="Upcoming bookings" />
        {upcoming.length === 0 ? (
          <EmptyState
            icon={<CalendarClock />}
            title="Nothing booked yet"
            description="Your upcoming sessions will show up here with their booking reference."
            action={<Link href="/book" className="btn btn-ghost">Find a slot</Link>}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {upcoming.map((b) => (
              <UpcomingCard key={b.id} booking={b} tz={tz} currency={currency} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="history" className="grid gap-4">
        <SectionTitle id="history" icon={<History />} title="Booking history" />
        {history.length === 0 ? (
          <p className="panel p-5 text-sm text-muted-foreground">Past, cancelled and completed sessions will appear here.</p>
        ) : (
          <div className="panel overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b border-line">
                  <th className="px-5 py-3 font-medium">Reference</th>
                  <th className="px-5 py-3 font-medium">When</th>
                  <th className="px-5 py-3 font-medium">Station</th>
                  <th className="px-5 py-3 font-medium">Total</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {history.map((b) => (
                  <tr key={b.id} className="border-b border-line last:border-0">
                    <td className="px-5 py-3">
                      <Link href={`/booking/${b.reference}`} className="font-mono underline-offset-4 hover:underline">
                        {b.reference}
                      </Link>
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap">{formatDateTime(b.startAt, tz)}</td>
                    <td className="px-5 py-3">{b.station.name}</td>
                    <td className="px-5 py-3 tabular-nums">{formatMoney(b.total, currency)}</td>
                    <td className="px-5 py-3">
                      <StatusPill status={b.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="payments" className="grid content-start gap-4">
          <SectionTitle id="payments" icon={<Receipt />} title="Payment history" />
          {payments.length === 0 ? (
            <p className="panel p-5 text-sm text-muted-foreground">
              Payments you make at the venue are recorded here against your bookings.
            </p>
          ) : (
            <ul className="panel divide-y divide-line">
              {payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
                  <div>
                    <p className="font-medium tabular-nums">{formatMoney(p.amount, currency)}</p>
                    <p className="text-xs text-muted-foreground">
                      {titleCase(p.method)} · {p.reference}
                      {p.paidAt ? ` · ${formatDate(p.paidAt, tz)}` : ""}
                    </p>
                  </div>
                  <StatusPill status={p.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="profile" className="grid content-start gap-4">
          <SectionTitle id="profile" title="Profile" />
          <div className="panel p-5 sm:p-6">
            <ProfileForm fullName={user.name} email={user.email ?? ""} />
          </div>
        </section>
      </div>

      <section aria-labelledby="favourites" className="grid gap-4">
        <SectionTitle id="favourites" icon={<Gamepad2 />} title="Favourite games" />
        {favourites.length === 0 ? (
          <EmptyState
            icon={<Gamepad2 />}
            title="No favourites yet"
            description="Tap the heart on any game to keep it here."
            action={<Link href="/games" className="btn btn-ghost">Browse games</Link>}
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {favourites.map(({ game }) => (
              <div key={game.id} className="group relative">
                <GameCover
                  title={game.title}
                  genre={game.category?.name}
                  coverImageUrl={game.coverImageUrl}
                  className="aspect-[3/4] w-full rounded-xl"
                />
                <FavouriteButton gameId={game.id} initial className="absolute top-2 right-2" />
                <p className="mt-2 truncate text-sm font-medium">{game.title}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function UpcomingCard({ booking: b, tz, currency }: { booking: BookingView; tz: string; currency: string }) {
  const canRequestCancel = ["PENDING", "CONFIRMED"].includes(b.status) && !b.cancellationRequestedAt;
  return (
    <article className="panel-raised grid gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs tracking-widest text-muted-foreground">{b.reference}</p>
          <p className="mt-1 text-lg font-semibold">{b.station.name}</p>
        </div>
        <StatusPill status={b.status} />
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Date</dt>
          <dd className="font-medium">{formatDate(b.startAt, tz)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Time</dt>
          <dd className="font-medium">
            {formatTime(b.startAt, tz)} · {durationLabel(b.durationMinutes)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Players</dt>
          <dd className="font-medium">{b.players}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Total</dt>
          <dd className="font-medium">{b.total === null ? "At venue" : formatMoney(b.total, currency)}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <Link href={`/booking/${b.reference}`} className="text-sm font-medium underline-offset-4 hover:underline">
          View confirmation
        </Link>
        {b.cancellationRequestedAt ? (
          <p className="text-sm text-warning">Cancellation requested — awaiting the venue</p>
        ) : canRequestCancel ? (
          <CancelRequest bookingId={b.id} />
        ) : null}
      </div>
    </article>
  );
}

function SectionTitle({ id, icon, title }: { id: string; icon?: React.ReactNode; title: string }) {
  return (
    <h2 id={id} className="flex items-center gap-2.5 text-xl font-semibold">
      {icon && (
        <span className="text-volt [&_svg]:size-5" aria-hidden>
          {icon}
        </span>
      )}
      {title}
    </h2>
  );
}

function AccountSkeleton() {
  return (
    <div className="grid gap-6" aria-busy="true">
      <div className="h-20 w-72 animate-pulse rounded-xl bg-white/5" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-48 animate-pulse rounded-2xl bg-white/5" />
        <div className="h-48 animate-pulse rounded-2xl bg-white/5" />
      </div>
    </div>
  );
}
