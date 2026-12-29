import { Trophy } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { formatTime, localParts } from "@/lib/time";
import type { TournamentDto } from "@/server/services/site";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

/** Upcoming tournaments on the home page. Rendered only when there is at least one. */
export function Tournaments({ items, currency, timezone }: { items: TournamentDto[]; currency: string; timezone: string }) {
  return (
    <section id="tournaments" className="scroll-mt-20 border-t border-line">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
        <p className="font-mono text-xs tracking-[0.22em] text-volt uppercase">Events</p>
        <h2 className="mt-2 font-heading text-5xl leading-[0.9] font-black sm:text-7xl">Tournaments</h2>
        <ul className="mt-10 grid gap-4">
          {items.map((t) => {
            const when = localParts(new Date(t.startsAt), timezone);
            const [, month, day] = when.dateStr.split("-");
            const facts = [
              t.format && ["Format", t.format],
              t.entryFee !== null && ["Entry", t.entryFee === 0 ? "Free" : formatMoney(t.entryFee, currency)],
              t.prize && ["Prize", t.prize],
              t.maxEntries && ["Places", String(t.maxEntries)],
            ].filter(Boolean) as [string, string][];
            return (
              <li key={t.id} className="grid overflow-hidden border border-line bg-paper sm:grid-cols-[9rem_minmax(0,1fr)] md:grid-cols-[9rem_minmax(0,1fr)_11rem]">
                {/* date plate */}
                <div className="flex items-center gap-4 bg-drop p-5 text-paper sm:flex-col sm:items-start sm:justify-center sm:gap-0">
                  <p className="font-mono text-xs tracking-[0.22em] uppercase opacity-70">{DAYS[when.dayOfWeek]}</p>
                  <p className="font-heading text-6xl leading-none font-black tabular-nums">{day}</p>
                  <p className="font-mono text-xs tracking-[0.22em] uppercase opacity-70">
                    {MONTHS[Number(month) - 1]} · {formatTime(t.startsAt, timezone)}
                  </p>
                </div>
                <div className="min-w-0 p-5 sm:p-7">
                  {t.gameTitle && <p className="font-mono text-[0.68rem] tracking-[0.22em] text-volt uppercase">{t.gameTitle}</p>}
                  <h3 className="mt-1 font-heading text-3xl leading-tight font-black">{t.title}</h3>
                  {t.description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{t.description}</p>}
                  {facts.length > 0 && (
                    <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-4">
                      {facts.map(([term, value]) => (
                        <div key={term}>
                          <dt className="font-mono text-[0.65rem] tracking-[0.22em] text-muted-foreground uppercase">{term}</dt>
                          <dd className="mt-0.5 font-semibold">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {t.registerInfo && (
                    <p className="mt-5 border-l-2 border-volt pl-3 text-sm">
                      <span className="font-semibold">To register:</span> {t.registerInfo}
                    </p>
                  )}
                </div>
                <div className="relative hidden bg-surface-2 md:block">
                  {t.coverImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={t.coverImageUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <div className="absolute inset-0 grid place-items-center text-muted-foreground">
                      <Trophy className="size-10" strokeWidth={1.25} aria-hidden />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
