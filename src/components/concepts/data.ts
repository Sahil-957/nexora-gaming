import { addDays, dayOfWeek, formatDateStr, localParts } from "@/lib/time";
import { durationOptions } from "@/server/services/availability";
import { getGames, getSite, getStations } from "@/server/services/site";

export type ConceptStation = { id: string; slug: string; name: string; capacity: number; hourlyRate: number | null };
export type ConceptSetup = { key: string; kind: "couch" | "racing"; label: string; blurb: string; stations: ConceptStation[] };
export type ConceptGame = {
  id: string;
  title: string;
  genre: string | null;
  description: string | null;
  platform: string | null;
  coverImageUrl: string | null;
  minPlayers: number;
  maxPlayers: number;
};
export type ConceptData = {
  venue: string;
  area: string | null;
  headline: string;
  setups: ConceptSetup[];
  dates: { date: string; label: string; short: string; closed: boolean }[];
  durations: number[];
  currency: string;
  games: ConceptGame[];
};

/**
 * Everything a landing-page concept needs, read from the same services the
 * live site uses: real stations, games, opening days and session lengths.
 * Must be called at request time (it depends on today's date).
 */
export async function getConceptData(): Promise<ConceptData> {
  const [site, stations, games] = await Promise.all([getSite(), getStations(), getGames()]);
  const bookable = site.settings.onlineBookingEnabled
    ? stations.filter((s) => s.isBookableOnline && s.status === "AVAILABLE")
    : [];

  const setups: ConceptSetup[] = [];
  for (const station of bookable) {
    const racing = station.type === "SIMULATOR";
    const key = racing ? "racing" : "couch";
    let setup = setups.find((s) => s.key === key);
    if (!setup) {
      setup = {
        key,
        kind: key,
        label: racing ? "Racing sim" : "Couch + PS5",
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
  const closedDays = new Set(site.hours.filter((h) => h.isClosed).map((h) => h.dayOfWeek));
  const todayHours = site.hours.find((h) => h.dayOfWeek === now.dayOfWeek);
  const tooLateToday =
    !todayHours || now.minutes + site.settings.leadTimeMinutes > todayHours.closesAt - site.settings.minBookingMinutes;
  const dates = Array.from({ length: Math.min(5, site.settings.maxAdvanceDays + 1) }, (_, i) => {
    const date = addDays(now.dateStr, i);
    const label = i === 0 ? "Today" : i === 1 ? "Tomorrow" : formatDateStr(date);
    return { date, label, short: formatDateStr(date), closed: closedDays.has(dayOfWeek(date)) || (i === 0 && tooLateToday) };
  });

  return {
    venue: site.settings.businessName || "Nexora Gaming",
    area: site.location.area || null,
    headline: site.settings.heroHeadline || "Play Beyond Reality.",
    setups,
    dates,
    durations: durationOptions(site).slice(0, 4),
    currency: site.settings.currency,
    games: [...games.filter((g) => g.isFeatured), ...games.filter((g) => !g.isFeatured)].slice(0, 12).map((g) => ({
      id: g.id,
      title: g.title,
      genre: g.genre,
      description: g.description,
      platform: g.platform,
      coverImageUrl: g.coverImageUrl,
      minPlayers: g.minPlayers,
      maxPlayers: g.maxPlayers,
    })),
  };
}
