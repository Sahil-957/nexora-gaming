import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export const metadata: Metadata = { title: "Design concepts", robots: { index: false } };

/**
 * Gallery of complete landing-page designs for the owner to choose from.
 * Every concept is a working page on real data: the times shown are really
 * free and tapping one continues into the real booking page.
 */
const CONCEPTS = [
  { href: "/", name: "Arcade Card", flow: "Cartoon hero with a booking card, then a game shelf with cases to tap.", feel: "Playful, chunky outlines, sticker colours." },
  { href: "/concepts/split", name: "Split Screen", flow: "The first screen is two halves: Couch + PS5 or Racing sim. The half you pick grows into the booking form.", feel: "Bold colour blocks, big type, game carousel below." },
  { href: "/concepts/console", name: "Game Menu", flow: "Works like a game-select screen: a row of game tiles, the chosen game as the headline, and a booking dock fixed at the bottom.", feel: "Soft gradient, floating dark dock." },
  { href: "/concepts/board", name: "Live Board", flow: "No hero. A timetable of every station for the day; green times are free, tap one to book. Game list at the side.", feel: "Practical, dense, fastest to use." },
  { href: "/concepts/pills", name: "Reservation Bar", flow: "Like booking a table: one pill bar (what, day, length) and Find a time; matching times open underneath.", feel: "Calm, airy, thin elegant type." },
  { href: "/concepts/live", name: "Live Now", flow: "Scoreboard cards: each station shows its next free time in huge numbers with the following times as chips.", feel: "Scoreboard numbers, green chips, built for phones." },
  { href: "/concepts/app", name: "Pocket App", flow: "Behaves like a phone app: bottom tab bar with a raised Book button, Home, Games and Book screens.", feel: "App cards, thumb-sized controls." },
  { href: "/concepts/floor", name: "Floor Plan", flow: "A drawn top-down room. Tap a couch or the racing rig and its free times open beside it.", feel: "Illustrated, shows which spots still have times." },
  { href: "/concepts/wizard", name: "One Question", flow: "One big question per screen (what, day, how long, game), then the matching free times.", feel: "Friendly, giant buttons, progress bar." },
  { href: "/concepts/ticket", name: "Race Ticket", flow: "You fill in a ticket; the tear-off stub fills up as you choose, then you claim it.", feel: "Premium: bone paper, carbon ink, one violet accent, condensed race type." },
];

export default function ConceptsPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-12">
      <p className="eyebrow">Choose a design</p>
      <h1 className="display mt-3 text-4xl sm:text-5xl">Ten ways the site could work.</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        Each one is a complete, working landing page with its own layout and its own way of booking. Open them on your phone
        too. The Themes button in the corner changes colours and fonts on any of them.
      </p>
      <ol className="mt-10 grid gap-4 sm:grid-cols-2">
        {CONCEPTS.map((c, i) => (
          <li key={c.href}>
            <Link href={c.href} className="panel group flex h-full flex-col gap-2 p-5 transition-transform hover:-translate-y-1">
              <span className="flex items-center justify-between">
                <span className="font-heading text-xl font-semibold">
                  <span className="mr-2 font-mono text-sm text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                  {c.name}
                </span>
                <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" aria-hidden />
              </span>
              <span className="text-sm">{c.flow}</span>
              <span className="mt-auto text-sm text-muted-foreground">{c.feel}</span>
            </Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
