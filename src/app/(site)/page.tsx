import { existsSync } from "node:fs";
import path from "node:path";
import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { ArrowUpRight } from "lucide-react";
import { getConceptData } from "@/components/home/data";
import { PlayFlow, type SetupPhotos } from "@/components/home/play-flow";
import { Tournaments } from "@/components/home/tournaments";
import { getSite, getUpcomingTournaments } from "@/server/services/site";

const STEPS = [
  ["Say who is playing", "Solo, doubles, the racing sim or a whole squad. We work out how many setups you need."],
  ["Pick a game and a time", "Take a case off the shelf, then choose from times that are really free."],
  ["Arrive and play", "Confirm with your details, show up, and your setup is ready."],
];

export default function HomePage() {
  return (
    <div className="tk flex flex-1 flex-col">
      <Suspense fallback={<div className="mx-auto h-[42rem] w-full max-w-6xl px-5 sm:px-8" aria-hidden />}>
        <FlowLoader />
      </Suspense>

      {/* Only present while the admin has an upcoming, published tournament. */}
      <Suspense fallback={null}>
        <TournamentsLoader />
      </Suspense>

      <section className="border-t border-line">
        <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <h2 className="font-heading text-5xl leading-[0.9] font-black uppercase sm:text-7xl">How it works</h2>
          <ol className="mt-8 grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-3">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="bg-paper p-8">
                <p className="font-mono text-xs text-volt">0{i + 1}</p>
                <p className="mt-6 font-heading text-3xl leading-none font-bold uppercase">{title}</p>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-sm font-semibold">
            {[
              ["/pricing", "Pricing"],
              ["/games", "All games"],
              ["/contact", "Find us and opening hours"],
            ].map(([href, text]) => (
              <Link key={href} href={href} className="inline-flex items-center gap-1 border-b border-drop pb-0.5 hover:border-volt hover:text-volt">
                {text} <ArrowUpRight className="size-4" aria-hidden />
              </Link>
            ))}
          </div>
          <p className="mt-10 text-xs text-muted-foreground">
            Controller photos: Chris Woodrich and Alex Cochrane, CC BY-SA 4.0, via Wikimedia Commons (backdrop removed). Cover art belongs to each game&apos;s publisher.
          </p>
        </div>
      </section>
    </div>
  );
}

/**
 * The venue's own photo for a hero option, if one has been added as
 * public/uploads/setups/<solo|duo|racing|squad>.jpg (or .png / .webp).
 * Without one the drawn setup is shown.
 */
function setupPhotos(): SetupPhotos {
  const photos: SetupPhotos = {};
  for (const key of ["solo", "duo", "racing", "squad"] as const) {
    for (const ext of ["jpg", "png", "webp"]) {
      if (existsSync(path.join(process.cwd(), "public", "uploads", "setups", `${key}.${ext}`))) {
        photos[key] = `/uploads/setups/${key}.${ext}`;
        break;
      }
    }
  }
  return photos;
}

async function FlowLoader() {
  // The bookable days depend on "today", so this renders per request.
  await io();
  return <PlayFlow {...(await getConceptData())} photos={setupPhotos()} />;
}

async function TournamentsLoader() {
  // "Upcoming" depends on the current time, so this is decided per request.
  await io();
  const [site, upcoming] = await Promise.all([getSite(), getUpcomingTournaments()]);
  if (upcoming.length === 0) return null;
  return <Tournaments items={upcoming} currency={site.settings.currency} timezone={site.location.timezone} />;
}
