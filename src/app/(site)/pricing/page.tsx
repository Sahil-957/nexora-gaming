import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Crown, Sparkles, Tag, Users } from "lucide-react";
import { InstagramIcon } from "@/components/site/brand";
import { PageHero } from "@/components/site/page-hero";
import { StationIcon, playersLabel, stationTypeLabel } from "@/components/site/station";
import { formatMoney } from "@/lib/format";
import { durationLabel } from "@/lib/time";
import {
  getPricingItems,
  getSite,
  getStations,
  type PricingItemDto,
} from "@/server/services/site";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Hourly rates, session packages and offers at Nexora Gaming.",
};

export default async function PricingPage() {
  const [site, stations, items] = await Promise.all([getSite(), getStations(), getPricingItems()]);
  const { settings } = site;
  const currency = settings.currency;

  const packages = items.filter((i) => i.kind === "PACKAGE");
  const offers = items.filter((i) => i.kind === "OFFER");
  const memberships = settings.membershipsEnabled ? items.filter((i) => i.kind === "MEMBERSHIP") : [];

  const anyRate = stations.some((s) => s.hourlyRate !== null);
  const nothingPublished = !anyRate && packages.length + offers.length + memberships.length === 0;

  return (
    <>
      <PageHero
        eyebrow="Pricing"
        title="Pay for the time you play."
        description="Rates are per station, per hour. The exact total for your session is shown before you confirm a booking."
      />

      <div className="container-x grid gap-16 py-12 sm:py-16">
        {nothingPublished && (
          <div className="panel p-8 text-center sm:p-12">
            <h2 className="text-xl font-semibold">Rates are being finalised</h2>
            <p className="mx-auto mt-2 max-w-lg text-muted-foreground">
              Ask at the counter{settings.instagramUrl ? " or message us on Instagram" : ""} for current
              prices. You can still reserve a station online.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link href="/book" className="btn btn-primary">
                Book a station
              </Link>
              {settings.instagramUrl && (
                <a href={settings.instagramUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                  <InstagramIcon /> Message us
                </a>
              )}
            </div>
          </div>
        )}

        {stations.length > 0 && (
          <section aria-labelledby="hourly">
            <h2 id="hourly" className="display text-2xl sm:text-3xl">
              Hourly rates
            </h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {stations.map((station) => (
                <li key={station.id} className="panel flex flex-col gap-6 p-6">
                  <div className="flex items-center gap-3">
                    <span className="grid size-11 place-items-center rounded-xl border border-line bg-white/[0.04] text-volt">
                      <StationIcon type={station.type} className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold">{station.name}</h3>
                      <p className="truncate text-xs text-muted-foreground">
                        {[stationTypeLabel(station.type), ...station.platforms].join(" · ")}
                      </p>
                    </div>
                  </div>

                  <div>
                    {station.hourlyRate !== null ? (
                      <p>
                        <span className="display text-4xl">{formatMoney(station.hourlyRate, currency)}</span>
                        <span className="text-muted-foreground"> / hour</span>
                      </p>
                    ) : (
                      <p className="display text-2xl text-foreground/80">Price on request</p>
                    )}
                  </div>

                  <ul className="mt-auto grid gap-2 border-t border-line pt-4 text-sm text-muted-foreground">
                    <li className="flex items-center gap-2">
                      <Users className="size-4" aria-hidden />
                      {playersLabel(station.capacity)}
                    </li>
                    {station.hourlyRate !== null && station.capacity > station.includedPlayers && (
                      <li>
                        {station.extraPlayerRate !== null && station.extraPlayerRate > 0
                          ? `Rate covers ${station.includedPlayers} ${station.includedPlayers === 1 ? "player" : "players"}; each extra player is ${formatMoney(station.extraPlayerRate, currency)} / hour.`
                          : `Rate covers the whole group.`}
                      </li>
                    )}
                    {station.status === "MAINTENANCE" && (
                      <li className="text-warning">Currently under maintenance</li>
                    )}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        )}

        <ItemSection id="packages" title="Session packages" icon={<Tag className="size-5" aria-hidden />} items={packages} currency={currency} />
        <ItemSection id="offers" title="Special offers" icon={<Sparkles className="size-5" aria-hidden />} items={offers} currency={currency} />
        <ItemSection id="memberships" title="Memberships" icon={<Crown className="size-5" aria-hidden />} items={memberships} currency={currency} />

        <section className="panel flex flex-col items-start justify-between gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="text-xl font-semibold">See your exact price</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose a station, time and group size — the total is calculated before you confirm.
            </p>
          </div>
          <Link href="/book" className="btn btn-primary">
            Book a session <ArrowRight className="size-4" aria-hidden />
          </Link>
        </section>
      </div>
    </>
  );
}

function ItemSection({
  id,
  title,
  icon,
  items,
  currency,
}: {
  id: string;
  title: string;
  icon: React.ReactNode;
  items: PricingItemDto[];
  currency: string;
}) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="display flex items-center gap-3 text-2xl sm:text-3xl">
        <span className="text-volt">{icon}</span>
        {title}
      </h2>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <li key={item.id} className="panel-raised flex flex-col gap-4 p-6">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-lg font-semibold">{item.name}</h3>
              {item.badge && (
                <span className="shrink-0 rounded-full bg-volt/15 px-2.5 py-0.5 text-xs text-volt">
                  {item.badge}
                </span>
              )}
            </div>
            {item.description && (
              <p className="text-sm whitespace-pre-line text-muted-foreground">{item.description}</p>
            )}
            <div className="mt-auto flex items-end justify-between gap-4 border-t border-line pt-4">
              <span className="text-sm text-muted-foreground">
                {item.durationMinutes ? durationLabel(item.durationMinutes) : ""}
              </span>
              <span className="display text-2xl">
                {item.price !== null ? formatMoney(item.price, currency) : "Ask us"}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
