import Link from "next/link";
import { cacheLife } from "next/cache";
import { getSite, type Site } from "@/server/services/site";
import { DAY_NAMES, minutesLabel } from "@/lib/time";
import { displayPhone } from "@/lib/format";
import { InstagramIcon, Wordmark, instagramHandle } from "./brand";

/** One-line address from whatever parts the owner has filled in. */
export function addressLines(location: Site["location"]) {
  const first = [location.addressLine, location.area].filter(Boolean).join(", ");
  const second = [location.city, location.state, location.postalCode].filter(Boolean).join(", ");
  return [first, second].filter(Boolean);
}

/**
 * Groups consecutive days with identical hours: "Mon – Fri · 10:00 AM – 11:00 PM".
 * Starts the week on Monday.
 */
export function hoursSummary(hours: Site["hours"]) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const groups: { from: number; to: number; text: string }[] = [];
  for (const day of order) {
    const h = hours.find((entry) => entry.dayOfWeek === day);
    if (!h) continue;
    const text = h.isClosed ? "Closed" : `${minutesLabel(h.opensAt)} – ${minutesLabel(h.closesAt)}`;
    const last = groups[groups.length - 1];
    if (last && last.text === text) last.to = day;
    else groups.push({ from: day, to: day, text });
  }
  const short = (day: number) => DAY_NAMES[day].slice(0, 3);
  return groups.map((g) => ({
    days: g.from === g.to ? short(g.from) : `${short(g.from)} – ${short(g.to)}`,
    text: g.text,
  }));
}

export async function SiteFooter() {
  "use cache";
  cacheLife("days");

  const site = await getSite();
  const { settings, location } = site;
  const year = new Date().getFullYear();
  const address = addressLines(location);
  const hours = hoursSummary(site.hours);
  const handle = instagramHandle(settings.instagramUrl);

  return (
    <footer className="relative mt-auto border-t border-line bg-surface/40">
      <div className="container-x grid gap-12 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="grid content-start gap-4">
          <Wordmark />
          <p className="max-w-xs text-sm text-muted-foreground">
            {settings.tagline ||
              `Gaming lounge in ${[location.area, location.city].filter(Boolean).join(", ") || "Navi Mumbai"}.`}
          </p>
          {settings.instagramUrl && (
            <a
              href={settings.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-fit items-center gap-2 rounded-full border border-line px-4 py-2 text-sm text-muted-foreground transition-colors hover:border-white/20 hover:text-foreground"
            >
              <InstagramIcon />
              {handle ?? "Instagram"}
            </a>
          )}
        </div>

        <nav aria-label="Footer" className="grid content-start gap-3 text-sm">
          <p className="pixel-label text-volt">Explore</p>
          {[
            ["/book", "Book a session"],
            ["/games", "Games"],
            ["/pricing", "Pricing"],
            ["/contact", "Contact"],
            ["/account", "Your account"],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="w-fit text-foreground/80 hover:text-foreground">
              {label}
            </Link>
          ))}
        </nav>

        <div className="grid content-start gap-3 text-sm">
          <p className="pixel-label text-volt">Visit</p>
          {address.length > 0 && (
            <address className="text-foreground/80 not-italic">
              {address.map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
            </address>
          )}
          {settings.googleMapsUrl && (
            <a
              href={settings.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-fit text-foreground/80 underline-offset-4 hover:text-foreground hover:underline"
            >
              Get directions
            </a>
          )}
          {settings.phone && (
            <a href={`tel:${settings.phone}`} className="w-fit text-foreground/80 hover:text-foreground">
              {displayPhone(settings.phone)}
            </a>
          )}
        </div>

        <div className="grid content-start gap-3 text-sm">
          <p className="pixel-label text-volt">Hours</p>
          {hours.length > 0 ? (
            <dl className="grid gap-1.5">
              {hours.map((row) => (
                <div key={row.days} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{row.days}</dt>
                  <dd className="text-foreground/80">{row.text}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-muted-foreground">Hours will be posted soon.</p>
          )}
        </div>
      </div>

      <div className="border-t border-line">
        <div className="container-x flex flex-col items-start justify-between gap-2 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>
            © {year} {settings.businessName}. All rights reserved.
          </p>
          <Link href="/team-login" className="hover:text-foreground">
            Team sign-in
          </Link>
        </div>
      </div>
    </footer>
  );
}
