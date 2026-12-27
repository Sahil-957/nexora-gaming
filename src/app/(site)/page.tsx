import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  Flag,
  MonitorPlay,
  MousePointerClick,
  Quote,
  Radio,
  ShieldCheck,
  Sofa,
  Star,
  Timer,
  Zap,
} from "lucide-react";
import { EmptyState } from "@/components/shared/status";
import { InstagramIcon, instagramHandle } from "@/components/site/brand";
import { GameShelf } from "@/components/site/game-shelf";
import { HeroBooker, HeroBookerSkeleton, type HeroSetup } from "@/components/site/hero-booker";
import { PickProvider } from "@/components/site/pick-context";
import { CouchArt } from "@/components/site/setup-art";
import { HoursTable, OpenNowBadge } from "@/components/site/hours";
import { Address, ContactLinks, MapEmbed } from "@/components/site/location";
import {
  Counter,
  Magnetic,
  Marquee,
  Parallax,
  Reveal,
  ScrollProgressLine,
  SplitHeading,
} from "@/components/site/motion";
import { StationCard, stationTypeLabel } from "@/components/site/station";
import { formatMoney } from "@/lib/format";
import { addDays, dayOfWeek, durationLabel, formatDateStr, localParts } from "@/lib/time";
import { durationOptions } from "@/server/services/availability";
import {
  getGames,
  getPricingItems,
  getSite,
  getStations,
  getTestimonials,
} from "@/server/services/site";

export default async function HomePage() {
  const [site, stations, games, pricingItems, testimonials] = await Promise.all([
    getSite(),
    getStations(),
    getGames(),
    getPricingItems(),
    getTestimonials(),
  ]);
  const { settings, location } = site;
  const place = [location.area, location.city].filter(Boolean).join(", ");

  const openDays = site.hours.filter((h) => !h.isClosed).length;
  const genres = [...new Set(games.map((g) => g.genre).filter((g): g is string => Boolean(g)))];
  const stats = [
    { value: stations.length, label: stations.length === 1 ? "Station" : "Stations" },
    { value: games.length, label: games.length === 1 ? "Game" : "Games" },
    { value: openDays, label: "Days a week" },
  ].filter((stat) => stat.value > 0);

  // Featured games first, and at most two shelves' worth.
  const shelfGames = [...games.filter((g) => g.isFeatured), ...games.filter((g) => !g.isFeatured)].slice(0, 12);
  const marqueeItems = [...games.map((g) => g.title), ...genres];
  const platforms = [...new Set(stations.flatMap((s) => s.platforms))];

  const ratedStations = stations.filter((s) => s.hourlyRate !== null);
  const visibleItems = pricingItems.filter((i) => i.kind !== "MEMBERSHIP" || settings.membershipsEnabled);
  const handle = instagramHandle(settings.instagramUrl);

  return (
    <PickProvider>
      {/* ───────────── Hero: book the couch + PS5 or the racing sim ───────────── */}
      <section className="relative -mt-16 overflow-hidden pt-16">
        <div className="bg-grid mask-fade-b pointer-events-none absolute inset-0" aria-hidden />
        <div aria-hidden className="pointer-events-none absolute -top-32 -left-32 size-[30rem] rounded-full bg-volt-soft blur-[90px]" />
        <div aria-hidden className="pointer-events-none absolute top-40 -right-40 size-[26rem] rounded-full bg-sun/60 blur-[100px]" />
        <div className="container-x relative grid items-start gap-10 pt-10 pb-16 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12 lg:pb-20">
          <div className="relative z-10 grid gap-7 lg:sticky lg:top-28">
            <div className="flex flex-wrap items-center gap-3">
              <p className="eyebrow">PS5 gaming · Racing sim{location.area ? ` · ${location.area}` : ""}</p>
              <OpenNowBadge hours={site.hours} timezone={location.timezone} />
            </div>

            <SplitHeading
              as="h1"
              immediate
              text={settings.heroHeadline || "Play Beyond Reality."}
              className="display text-[2.75rem] leading-[0.98] sm:text-6xl xl:text-7xl"
            />

            <Reveal immediate delay={0.35} y={16}>
              <p className="max-w-xl text-base text-muted-foreground sm:text-lg">
                {settings.heroSubline ||
                  settings.tagline ||
                  "Grab the couch and a PS5 with your crew, or strap into the racing sim. Pick a free time and it is yours."}
              </p>
            </Reveal>

            <Reveal immediate delay={0.45} y={16}>
              <ul className="grid gap-2.5 text-sm sm:text-base">
                {HERO_POINTS.map((point) => (
                  <li key={point.text} className="flex items-center gap-3">
                    <span className={`grid size-8 shrink-0 place-items-center rounded-xl border-2 border-drop text-drop shadow-[0_3px_0_0_var(--drop)] ${point.tone}`}>
                      <point.icon className="size-4" strokeWidth={2.5} aria-hidden />
                    </span>
                    {point.text}
                  </li>
                ))}
              </ul>
            </Reveal>

            {stats.length > 0 && (
              <Reveal immediate delay={0.55} y={16}>
                <dl className="mt-1 flex flex-wrap gap-3">
                  {stats.map((stat, index) => (
                    <div
                      key={stat.label}
                      className={`grid min-w-24 gap-1 rounded-2xl border-2 border-drop px-4 py-3 text-drop shadow-[0_4px_0_0_var(--drop)] ${SCORE_TONES[index % SCORE_TONES.length]}`}
                    >
                      <dd className="display text-3xl leading-none sm:text-4xl">
                        <Counter value={stat.value} />
                      </dd>
                      <dt className="pixel-label text-[0.6rem]">{stat.label}</dt>
                    </div>
                  ))}
                </dl>
              </Reveal>
            )}
          </div>

          <Reveal immediate delay={0.2} y={24}>
            <Suspense fallback={<HeroBookerSkeleton />}>
              <HeroBookerLoader />
            </Suspense>
          </Reveal>
        </div>
      </section>

      {/* ───────────── Ticker of real titles and genres ───────────── */}
      {marqueeItems.length > 0 && (
        <section aria-label="Games and genres on offer" className="overflow-hidden py-4">
          <div className="-mx-4 -rotate-1 border-y-[3px] border-drop bg-sun py-4 text-drop shadow-[0_6px_0_0_var(--drop)] sm:py-5">
            <Marquee items={marqueeItems} />
          </div>
        </section>
      )}

      {/* ───────────── About ───────────── */}
      <section className="section-y">
        <div className="container-x grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
          <div className="grid content-start gap-6">
            <Reveal>
              <p className="eyebrow">About</p>
            </Reveal>
            <SplitHeading
              text={place ? `${settings.businessName}, ${location.area ?? place}.` : `${settings.businessName}.`}
              className="display text-4xl sm:text-5xl"
            />
          </div>
          <div className="grid content-start gap-8">
            <Reveal>
              <p className="text-lg leading-relaxed whitespace-pre-line text-foreground/85 sm:text-xl">
                {settings.about ||
                  `${settings.businessName} is a PS5 gaming lounge with a racing sim in ${place || "Navi Mumbai"}. Reserve a station online, bring your crew and walk straight in to play.`}
              </p>
            </Reveal>
            {platforms.length > 0 && (
              <Reveal delay={0.1}>
                <p className="pixel-label mb-3 text-muted-foreground">
                  On the floor
                </p>
                <ul className="flex flex-wrap gap-2">
                  {platforms.map((platform) => (
                    <li
                      key={platform}
                      className="rounded-xl border-2 border-white/15 bg-surface-2 px-4 py-2 font-heading text-sm font-medium"
                    >
                      {platform}
                    </li>
                  ))}
                </ul>
              </Reveal>
            )}
            <Reveal delay={0.15}>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 text-sm font-medium text-foreground underline-offset-4 hover:underline"
              >
                Find us <ArrowUpRight className="size-4" aria-hidden />
              </Link>
            </Reveal>
          </div>
        </div>
      </section>

      <div className="container-x">
        <div className="hairline" />
      </div>

      {/* ───────────── Facilities: the real stations ───────────── */}
      <section className="section-y">
        <div className="container-x">
          <SectionHeading
            eyebrow="Facilities"
            title="Stations you can book."
            description="Every station below is live in our booking system. What you see is what you can reserve."
            action={{ href: "/book", label: "Check availability" }}
          />
          {stations.length > 0 ? (
            <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {stations.map((station, index) => (
                <Reveal as="li" key={station.id} delay={Math.min(index, 5) * 0.07}>
                  <StationCard station={station} currency={settings.currency} index={index} />
                </Reveal>
              ))}
            </ul>
          ) : (
            <EmptyState
              className="mt-12"
              icon={<MonitorPlay />}
              title="Stations are being set up"
              description="Our line-up will appear here as soon as it is published. Check back shortly."
              action={
                settings.instagramUrl ? (
                  <a href={settings.instagramUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                    <InstagramIcon /> Follow for updates
                  </a>
                ) : undefined
              }
            />
          )}
        </div>
      </section>

      {/* ───────────── The game shelf ───────────── */}
      {games.length > 0 && (
        <section id="shelf" className="section-y relative scroll-mt-16 overflow-hidden border-y-2 border-drop/10 bg-surface-2">
          <div className="container-x relative">
            <SectionHeading
              eyebrow="PS5 game shelf"
              title="Pick your game off the shelf."
              description="Tap a case to choose what you want to play, then pick your time. We will have it ready for you."
              action={{ href: "/games", label: "Browse all games" }}
            />
            <Reveal className="mt-12">
              <GameShelf
                games={shelfGames.map((g) => ({
                  id: g.id,
                  title: g.title,
                  genre: g.genre,
                  coverImageUrl: g.coverImageUrl,
                  minPlayers: g.minPlayers,
                  maxPlayers: g.maxPlayers,
                }))}
              />
            </Reveal>
          </div>
        </section>
      )}

      {/* ───────────── Experience: how booking works ───────────── */}
      <section className="section-y">
        <div className="container-x grid gap-14 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHeading
              eyebrow="The experience"
              title="From sofa to station in three taps."
              description="Booking is built around how you actually plan a session: decide where, decide when, then just turn up."
            />
            <Parallax distance={24} className="mt-10 hidden lg:block">
              <ul className="grid grid-cols-2 gap-3">
                {HIGHLIGHTS.map((item) => (
                  <li key={item.title} className="panel-raised p-5">
                    <HighlightIcon icon={item.icon} tone={item.tone} />
                    <p className="mt-4 text-sm font-medium">{item.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.body}</p>
                  </li>
                ))}
              </ul>
            </Parallax>
          </div>

          <div className="flex gap-6 sm:gap-8">
            <ScrollProgressLine className="mt-3 shrink-0" />
            <ol className="grid flex-1 gap-14 sm:gap-20">
              {STEPS.map((step, index) => (
                <Reveal as="li" key={step.title} className="grid gap-4">
                  <span
                    className={`sticker w-fit ${SCORE_TONES[index % SCORE_TONES.length]} ${index % 2 ? "rotate-2" : "-rotate-2"}`}
                    aria-hidden
                  >
                    <span className="pixel-label text-[0.7rem]">Level {index + 1}</span>
                  </span>
                  <h3 className="display text-2xl sm:text-3xl">{step.title}</h3>
                  <p className="max-w-md text-muted-foreground">{step.body}</p>
                </Reveal>
              ))}
              <Reveal as="li">
                <Link href="/book" className="btn btn-primary">
                  Start a booking <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Reveal>
            </ol>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2 lg:hidden">
            {HIGHLIGHTS.map((item) => (
              <Reveal as="li" key={item.title} className="panel-raised p-5">
                <HighlightIcon icon={item.icon} tone={item.tone} />
                <p className="mt-4 text-sm font-medium">{item.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.body}</p>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      {/* ───────────── Pricing overview ───────────── */}
      <section className="section-y border-y-2 border-drop/10 bg-surface-2">
        <div className="container-x">
          <SectionHeading
            eyebrow="Pricing"
            title="Simple, by the hour."
            action={{ href: "/pricing", label: "Full pricing" }}
          />

          {ratedStations.length === 0 && visibleItems.length === 0 ? (
            <Reveal className="panel mt-12 p-8 text-center sm:p-12">
              <p className="mx-auto max-w-lg text-muted-foreground">
                Rates are being finalised — ask at the counter
                {settings.instagramUrl ? " or message us on Instagram" : ""}. You can still reserve a
                station online today.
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
            </Reveal>
          ) : (
            <div className="mt-12 grid gap-6 lg:grid-cols-2">
              {ratedStations.length > 0 && (
                <Reveal className="panel p-6 sm:p-8">
                  <h3 className="pixel-label text-volt">
                    Hourly rates
                  </h3>
                  <ul className="mt-4">
                    {ratedStations.slice(0, 6).map((station) => (
                      <li
                        key={station.id}
                        className="flex items-baseline justify-between gap-4 border-b border-line py-4 last:border-0"
                      >
                        <span>
                          <span className="font-medium">{station.name}</span>
                          <span className="ml-2 text-sm text-muted-foreground">
                            {stationTypeLabel(station.type)}
                          </span>
                        </span>
                        <span className="shrink-0">
                          <span className="display text-xl">
                            {formatMoney(station.hourlyRate, settings.currency)}
                          </span>
                          <span className="text-sm text-muted-foreground"> / hr</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                  {ratedStations.length > 6 && (
                    <p className="mt-4 text-sm text-muted-foreground">
                      And {ratedStations.length - 6} more on the pricing page.
                    </p>
                  )}
                </Reveal>
              )}
              {visibleItems.length > 0 && (
                <div className="grid content-start gap-4">
                  {visibleItems.slice(0, 3).map((item, index) => (
                    <Reveal key={item.id} delay={index * 0.08} className="panel-raised flex items-start justify-between gap-6 p-6">
                      <div className="grid gap-1.5">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{item.name}</span>
                          {item.badge && (
                            <span className="sticker -rotate-2 bg-paper px-2 py-0.5 text-xs">
                              {item.badge}
                            </span>
                          )}
                        </p>
                        {item.description && (
                          <p className="line-clamp-2 text-sm text-muted-foreground">{item.description}</p>
                        )}
                        {item.durationMinutes && (
                          <p className="text-xs text-muted-foreground">{durationLabel(item.durationMinutes)}</p>
                        )}
                      </div>
                      {item.price !== null && (
                        <span className="display shrink-0 text-2xl">
                          {formatMoney(item.price, settings.currency)}
                        </span>
                      )}
                    </Reveal>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ───────────── Testimonials (only when the owner has published some) ───────────── */}
      {testimonials.length > 0 && (
        <section className="section-y">
          <div className="container-x">
            <SectionHeading eyebrow="Reviews" title="What players say." />
            <ul className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {testimonials.slice(0, 6).map((t, index) => (
                <Reveal as="li" key={t.id} delay={Math.min(index, 3) * 0.08}>
                  <figure className="panel flex h-full flex-col gap-5 p-6 sm:p-7">
                    <Quote className="size-6 text-volt" aria-hidden />
                    <blockquote className="text-foreground/90">{t.quote}</blockquote>
                    <figcaption className="mt-auto flex items-center justify-between gap-4 border-t border-line pt-4 text-sm">
                      <span>
                        <span className="font-medium">{t.authorName}</span>
                        {t.source && <span className="block text-xs text-muted-foreground">{t.source}</span>}
                      </span>
                      {t.rating ? (
                        <span className="flex gap-0.5" role="img" aria-label={`${t.rating} out of 5 stars`}>
                          {Array.from({ length: 5 }, (_, i) => (
                            <Star
                              key={i}
                              className={
                                i < (t.rating ?? 0) ? "size-3.5 fill-warning text-warning" : "size-3.5 text-white/15"
                              }
                              aria-hidden
                            />
                          ))}
                        </span>
                      ) : null}
                    </figcaption>
                  </figure>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ───────────── Location, contact, hours ───────────── */}
      <section className="section-y">
        <div className="container-x">
          <SectionHeading
            eyebrow="Visit"
            title={place ? `Find us in ${location.area ?? place}.` : "Find us."}
            action={{ href: "/contact", label: "Contact" }}
          />
          <div className="mt-12 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
            <Reveal>
              <MapEmbed site={site} className="h-80 lg:h-full lg:min-h-[28rem]" />
            </Reveal>
            <Reveal delay={0.1} className="grid content-start gap-6">
              <div className="panel grid gap-5 p-6 sm:p-7">
                <Address site={site} className="text-foreground/90" />
                <ContactLinks site={site} />
              </div>
              <div className="panel p-6 sm:p-7">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h3 className="pixel-label text-volt">
                    Opening hours
                  </h3>
                  <OpenNowBadge hours={site.hours} timezone={location.timezone} />
                </div>
                <HoursTable hours={site.hours} timezone={location.timezone} />
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ───────────── Instagram ───────────── */}
      {settings.instagramUrl && (
        <section aria-label="Instagram" className="border-y border-line">
          <a
            href={settings.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group container-x flex flex-col items-start justify-between gap-4 py-10 outline-none sm:flex-row sm:items-center sm:py-12"
          >
            <span className="flex items-center gap-4">
              <span className="grid size-12 place-items-center rounded-2xl border-2 border-drop bg-volt text-paper shadow-[0_4px_0_0_var(--drop)] transition-transform group-hover:-rotate-6">
                <InstagramIcon className="size-5" />
              </span>
              <span>
                <span className="pixel-label block text-volt">
                  Follow along
                </span>
                <span className="display block text-2xl break-all sm:text-4xl">{handle ?? "Instagram"}</span>
              </span>
            </span>
            <span className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors group-hover:text-foreground">
              Open Instagram
              <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
            </span>
          </a>
        </section>
      )}

      {/* ───────────── Final call to action ───────────── */}
      <section className="section-y">
        <div className="container-x">
          <Reveal className="relative isolate overflow-hidden rounded-[2rem] border-[3px] border-drop bg-grape px-6 py-16 text-center shadow-[0_8px_0_0_var(--drop)] sm:px-12 sm:py-24">
            <div aria-hidden className="bg-grid absolute inset-0 -z-10 opacity-80" />
            <p className="pixel-label mb-6 animate-blink text-sun">Player 1 ready?</p>
            <SplitHeading
              text="Ready when you are."
              className="display mx-auto max-w-3xl text-4xl text-paper sm:text-6xl"
            />
            <p className="mx-auto mt-5 max-w-md text-paper/90">
              Pick a station, choose a time and your spot is held.
            </p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Magnetic>
                <Link href="/book" className="btn btn-primary btn-lg group">
                  Book your session
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
                </Link>
              </Magnetic>
              <Link href="/pricing" className="btn btn-ghost btn-lg">
                See pricing
              </Link>
            </div>
          </Reveal>
        </div>
      </section>
    </PickProvider>
  );
}

const HERO_POINTS = [
  { icon: Sofa, tone: "bg-sun", text: "Couch + PS5 for you and your crew" },
  { icon: Flag, tone: "bg-coral", text: "Racing sim with wheel, pedals and seat" },
  { icon: Zap, tone: "bg-mint", text: "Tap a free time and it is held for you" },
];

/** The booking panel needs today's date, so it renders at request time. */
async function HeroBookerLoader() {
  await io();
  const [site, stations, games] = await Promise.all([getSite(), getStations(), getGames()]);
  const bookable = stations.filter((s) => s.isBookableOnline && s.status === "AVAILABLE");

  if (!site.settings.onlineBookingEnabled || bookable.length === 0) {
    return (
      <div className="rounded-[2rem] border-[3px] border-drop bg-paper p-6 text-center shadow-[0_8px_0_0_var(--drop)]">
        <CouchArt className="mx-auto w-full max-w-sm" />
        <p className="mt-4 font-heading text-xl font-semibold">Online booking opens soon</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          You cannot reserve online just yet. Get in touch and we will hold a spot for you.
        </p>
        <Link href="/contact" className="btn btn-primary mt-5">
          Contact us
        </Link>
      </div>
    );
  }

  // One tab per kind of setup the venue really has.
  const setups: HeroSetup[] = [];
  for (const station of bookable) {
    const racing = station.type === "SIMULATOR";
    const key = racing ? "racing" : station.type === "CONSOLE" ? "couch" : station.type;
    let setup = setups.find((s) => s.key === key);
    if (!setup) {
      setup = {
        key,
        kind: racing ? "racing" : "couch",
        label: racing ? "Racing sim" : station.type === "CONSOLE" ? "Couch + PS5" : stationTypeLabel(station.type),
        blurb: racing ? "Wheel, pedals, race seat" : "Sofa, big screen, controllers",
        stations: [],
      };
      setups.push(setup);
    }
    setup.stations.push({
      id: station.id,
      slug: station.slug,
      name: station.name,
      capacity: station.capacity,
      hourlyRate: station.hourlyRate,
    });
  }
  setups.sort((a, b) => Number(a.kind === "racing") - Number(b.kind === "racing"));

  const now = localParts(new Date(), site.location.timezone);
  const today = now.dateStr;
  const closedDays = new Set(site.hours.filter((h) => h.isClosed).map((h) => h.dayOfWeek));
  // Too late to start even the shortest session today? Then today is not offered.
  const todayHours = site.hours.find((h) => h.dayOfWeek === now.dayOfWeek);
  const tooLateToday =
    !todayHours ||
    now.minutes + site.settings.leadTimeMinutes > todayHours.closesAt - site.settings.minBookingMinutes;
  const dates = Array.from({ length: Math.min(5, site.settings.maxAdvanceDays + 1) }, (_, i) => {
    const date = addDays(today, i);
    return {
      date,
      label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : formatDateStr(date),
      closed: closedDays.has(dayOfWeek(date)) || (i === 0 && tooLateToday),
    };
  });

  return (
    <HeroBooker
      setups={setups}
      dates={dates}
      durations={durationOptions(site).slice(0, 4)}
      currency={site.settings.currency}
      games={games.map((g) => ({ id: g.id, title: g.title }))}
    />
  );
}

const SCORE_TONES = ["bg-mint", "bg-coral", "bg-sky", "bg-volt-soft"];

function HighlightIcon({ icon: Icon, tone }: { icon: React.ElementType; tone: string }) {
  return (
    <span className={`grid size-10 place-items-center rounded-xl border-2 border-drop text-drop shadow-[0_3px_0_0_var(--drop)] ${tone}`}>
      <Icon className="size-5" strokeWidth={2.4} aria-hidden />
    </span>
  );
}

// These describe how this booking system behaves — not claims about the venue.
const STEPS = [
  {
    title: "Pick your station",
    body: "Browse the stations, see how many players each one takes and choose the one that fits your group.",
  },
  {
    title: "Choose a time",
    body: "Pick a date and see the start times that are actually free. Select how long you want to play and the price updates as you go.",
  },
  {
    title: "Show up and play",
    body: "Confirm with your phone number and you get a booking reference straight away. Show it at the counter and you are in.",
  },
];

const HIGHLIGHTS = [
  {
    icon: Radio,
    tone: "bg-sky",
    title: "Live availability",
    body: "Time slots come straight from the booking system, so a free slot is really free.",
  },
  {
    icon: Zap,
    tone: "bg-coral",
    title: "Instant confirmation",
    body: "Your booking reference appears the moment you confirm.",
  },
  {
    icon: ShieldCheck,
    tone: "bg-mint",
    title: "No double bookings",
    body: "One station, one group, one time slot — guaranteed by the system.",
  },
  {
    icon: CalendarCheck,
    tone: "bg-volt-soft",
    title: "Your sessions in one place",
    body: "Sign in with your phone to see upcoming and past bookings.",
  },
  {
    icon: Timer,
    tone: "bg-coral",
    title: "Play as long as you like",
    body: "Choose your session length up front; staff can extend it if the station is free.",
  },
  {
    icon: MousePointerClick,
    tone: "bg-sky",
    title: "No app to install",
    body: "Everything runs in your browser, on your phone or laptop.",
  },
];

function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="grid gap-5">
        <Reveal>
          <p className="eyebrow">{eyebrow}</p>
        </Reveal>
        <SplitHeading text={title} className="display max-w-2xl text-4xl sm:text-5xl" />
        {description && (
          <Reveal delay={0.1}>
            <p className="max-w-xl text-muted-foreground">{description}</p>
          </Reveal>
        )}
      </div>
      {action && (
        <Reveal delay={0.15}>
          <Link
            href={action.href}
            className="btn btn-ghost group h-10 shrink-0 px-5 text-sm"
          >
            {action.label}
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </Reveal>
      )}
    </div>
  );
}
