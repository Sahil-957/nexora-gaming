import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";

/**
 * Public, shared content: business settings, opening hours, stations, games,
 * pricing and testimonials. These reads are cached and tagged; every admin
 * mutation calls `updateTag` for the matching tag, so changes show up on the
 * public site straight away.
 */

export const TAGS = {
  settings: "settings",
  stations: "stations",
  games: "games",
  pricing: "pricing",
  content: "content",
} as const;

export type Site = Awaited<ReturnType<typeof getSite>>;

export async function getSite() {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.settings);

  const location = await db.location.findFirst({
    where: { isPrimary: true },
    include: { settings: true, operatingHours: { orderBy: { dayOfWeek: "asc" } } },
  });
  if (!location || !location.settings) {
    throw new Error("The database has not been set up yet. Run `npm run db:seed`.");
  }
  const { settings: s, operatingHours, ...loc } = location;

  return {
    location: {
      id: loc.id,
      name: loc.name,
      addressLine: loc.addressLine,
      area: loc.area,
      city: loc.city,
      state: loc.state,
      postalCode: loc.postalCode,
      country: loc.country,
      timezone: loc.timezone,
      latitude: loc.latitude,
      longitude: loc.longitude,
    },
    settings: {
      businessName: s.businessName,
      tagline: s.tagline,
      about: s.about,
      heroHeadline: s.heroHeadline,
      heroSubline: s.heroSubline,
      announcement: s.announcement,
      phone: s.phone,
      whatsapp: s.whatsapp,
      email: s.email,
      instagramUrl: s.instagramUrl,
      googleMapsUrl: s.googleMapsUrl,
      currency: s.currency,
      onlineBookingEnabled: s.onlineBookingEnabled,
      slotIntervalMinutes: s.slotIntervalMinutes,
      minBookingMinutes: s.minBookingMinutes,
      maxBookingMinutes: s.maxBookingMinutes,
      maxAdvanceDays: s.maxAdvanceDays,
      leadTimeMinutes: s.leadTimeMinutes,
      requireOtpForGuests: s.requireOtpForGuests,
      membershipsEnabled: s.membershipsEnabled,
    },
    hours: operatingHours.map((h) => ({
      dayOfWeek: h.dayOfWeek,
      isClosed: h.isClosed,
      opensAt: h.opensAt,
      closesAt: h.closesAt,
    })),
  };
}

export type StationDto = Awaited<ReturnType<typeof getStations>>[number];

/** All stations that are not disabled, with their consoles and assigned games. */
export async function getStations() {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.stations, TAGS.games);

  const stations = await db.gamingStation.findMany({
    where: { status: { not: "DISABLED" } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      consoles: { select: { platform: true } },
      games: { select: { gameId: true } },
    },
  });

  return stations.map((s) => ({
    id: s.id,
    name: s.name,
    slug: s.slug,
    type: s.type,
    description: s.description,
    capacity: s.capacity,
    includedPlayers: s.includedPlayers,
    hourlyRate: s.hourlyRate === null ? null : Number(s.hourlyRate),
    extraPlayerRate: s.extraPlayerRate === null ? null : Number(s.extraPlayerRate),
    status: s.status,
    isBookableOnline: s.isBookableOnline,
    imageUrl: s.imageUrl,
    platforms: [...new Set(s.consoles.map((c) => c.platform))],
    gameIds: s.games.map((g) => g.gameId),
  }));
}

export type GameDto = Awaited<ReturnType<typeof getGames>>[number];

/** Games the venue currently offers. */
export async function getGames() {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.games);

  const games = await db.game.findMany({
    where: { isAvailable: true },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    include: { category: { select: { name: true, slug: true } } },
  });

  return games.map((g) => ({
    id: g.id,
    title: g.title,
    slug: g.slug,
    description: g.description,
    genre: g.category?.name ?? null,
    genreSlug: g.category?.slug ?? null,
    platform: g.platform,
    minPlayers: g.minPlayers,
    maxPlayers: g.maxPlayers,
    coverImageUrl: g.coverImageUrl,
    isFeatured: g.isFeatured,
  }));
}

export type PricingItemDto = Awaited<ReturnType<typeof getPricingItems>>[number];

export async function getPricingItems() {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.pricing);

  const items = await db.pricingItem.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return items.map((i) => ({
    id: i.id,
    kind: i.kind,
    name: i.name,
    description: i.description,
    price: i.price === null ? null : Number(i.price),
    durationMinutes: i.durationMinutes,
    badge: i.badge,
  }));
}

export async function getTestimonials() {
  "use cache";
  cacheLife("hours");
  cacheTag(TAGS.content);

  return db.testimonial.findMany({
    where: { isPublished: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    select: { id: true, authorName: true, quote: true, rating: true, source: true },
  });
}
