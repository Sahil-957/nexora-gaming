/**
 * OPTIONAL sample data for trying the app locally: a few stations, games and
 * one staff account. The venue is PS5-only with a racing sim, so the samples
 * are too, and the first four games are ones the venue has promoted on its
 * Instagram. Everything else is an example: the number of stations, their
 * names and rates, and the rest of the game list do not describe the real
 * venue. Do not run it against the production database.
 *
 *   npm run db:seed:demo
 */
import "dotenv/config";
import { randomBytes, scryptSync } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${scryptSync(password, salt, 64).toString("hex")}`;
}

const stations = [
  { name: "PS5 Station 1", slug: "console-bay-1", type: "CONSOLE", platform: "PlayStation 5", capacity: 4, includedPlayers: 2, hourlyRate: 200, extraPlayerRate: 50 },
  { name: "PS5 Station 2", slug: "console-bay-2", type: "CONSOLE", platform: "PlayStation 5", capacity: 4, includedPlayers: 2, hourlyRate: 200, extraPlayerRate: 50 },
  { name: "PS5 Station 3", slug: "pc-rig-1", type: "CONSOLE", platform: "PlayStation 5", capacity: 4, includedPlayers: 2, hourlyRate: 200, extraPlayerRate: 50 },
  { name: "Racing Sim", slug: "racing-seat", type: "SIMULATOR", platform: "Racing simulator", capacity: 1, includedPlayers: 1, hourlyRate: null, extraPlayerRate: null },
] as const;

const games = [
  // Promoted by the venue on Instagram.
  { title: "WWE 2K26", genre: "fighting", platform: "PlayStation 5", min: 1, max: 4, featured: true, description: "Wrestling with friends: singles, tag team and more." },
  { title: "Grand Theft Auto VI", genre: "action", platform: "PlayStation 5", min: 1, max: 1, featured: true, description: "Open-world action adventure." },
  { title: "Grand Theft Auto V", genre: "action", platform: "PlayStation 5", min: 1, max: 1, featured: true, description: "Open-world action adventure across Los Santos." },
  { title: "Uncharted 4: A Thief's End", genre: "adventure", platform: "PlayStation 5", min: 1, max: 1, featured: true, description: "A cinematic treasure-hunting adventure." },
  // Examples only.
  { title: "EA Sports FC 25", genre: "sports", platform: "PlayStation 5", min: 1, max: 4, featured: false, description: "Football with friends: quick matches, tournaments and co-op seasons." },
  { title: "Tekken 8", genre: "fighting", platform: "PlayStation 5", min: 1, max: 2, featured: false, description: "One-on-one 3D fighting with a deep roster." },
  { title: "Gran Turismo 7", genre: "racing", platform: "PlayStation 5", min: 1, max: 2, featured: false, description: "Circuit racing with hundreds of real cars." },
  { title: "Call of Duty: Modern Warfare III", genre: "shooter", platform: "PlayStation 5", min: 1, max: 2, featured: false, description: "Fast multiplayer shooter with split-screen support." },
  { title: "It Takes Two", genre: "adventure", platform: "PlayStation 5", min: 2, max: 2, featured: false, description: "A co-op adventure built for exactly two players." },
  { title: "Mortal Kombat 1", genre: "fighting", platform: "PlayStation 5", min: 1, max: 2, featured: false, description: "The classic fighting series, rebooted." },
];

async function main() {
  const location = await db.location.findFirst({ where: { isPrimary: true } });
  if (!location) throw new Error("Run `npm run db:seed` first.");

  const gameIds = new Map<string, { id: string; platform: string }>();
  for (const [index, g] of games.entries()) {
    const slug = g.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const category = await db.gameCategory.findUnique({ where: { slug: g.genre } });
    const game = await db.game.upsert({
      where: { slug },
      create: {
        title: g.title, slug, description: g.description, platform: g.platform,
        minPlayers: g.min, maxPlayers: g.max, isFeatured: g.featured,
        categoryId: category?.id, sortOrder: index,
      },
      update: {},
    });
    gameIds.set(slug, { id: game.id, platform: g.platform });
  }

  for (const [index, s] of stations.entries()) {
    const existing = await db.gamingStation.findUnique({ where: { slug: s.slug } });
    if (existing) continue;
    const station = await db.gamingStation.create({
      data: {
        locationId: location.id, name: s.name, slug: s.slug, type: s.type,
        capacity: s.capacity, includedPlayers: s.includedPlayers,
        hourlyRate: s.hourlyRate, extraPlayerRate: s.extraPlayerRate, sortOrder: index,
        description: "Sample station created by the demo seed.",
        consoles: { create: [{ platform: s.platform, controllers: s.capacity }] },
      },
    });
    const matching = [...gameIds.values()].filter((g) =>
      s.type === "CONSOLE" ? g.platform.includes("PlayStation") : false,
    );
    await db.stationGame.createMany({
      data: matching.map((g) => ({ stationId: station.id, gameId: g.id })),
      skipDuplicates: true,
    });
  }

  const staffRole = await db.role.findUniqueOrThrow({ where: { key: "STAFF" } });
  const staffEmail = "staff@nexora.local";
  await db.user.upsert({
    where: { email: staffEmail },
    create: {
      email: staffEmail,
      passwordHash: hashPassword("StaffDemo!2026"),
      roleId: staffRole.id,
      profile: { create: { fullName: "Demo Staff" } },
    },
    update: {},
  });

  console.log(`Demo data added: ${stations.length} sample stations, ${games.length} games.`);
  console.log(`Demo staff login: ${staffEmail} / StaffDemo!2026`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
