/**
 * Essential data only: roles and permissions, the venue's location record,
 * default settings, genres and the first administrator.
 *
 * The business details below (name, tagline, area, phone numbers, what the
 * venue offers) are taken from the venue's public Instagram profile,
 * @nexoragaming.official, and its Google Maps listing, as read on
 * 27 December 2026. It deliberately does NOT create stations, games, prices,
 * opening hours that are known to be right, or testimonials: those
 * are facts the owner enters in the admin panel.
 * Safe to run repeatedly.
 *
 *   npm run db:seed
 */
import "dotenv/config";
import { randomBytes, scryptSync } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { PERMISSIONS, ROLE_DEFINITIONS, ROLE_KEYS } from "../src/lib/auth/permissions";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${scryptSync(password, salt, 64).toString("hex")}`;
}

async function seedRoles() {
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await db.permission.upsert({ where: { key }, create: { key, description }, update: { description } });
  }
  for (const key of ROLE_KEYS) {
    const def = ROLE_DEFINITIONS[key];
    const role = await db.role.upsert({
      where: { key },
      create: { key, name: def.name, description: def.description },
      update: { name: def.name, description: def.description },
    });
    const permissions = await db.permission.findMany({ where: { key: { in: def.permissions } } });
    await db.rolePermission.deleteMany({ where: { roleId: role.id } });
    await db.rolePermission.createMany({
      data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id })),
    });
  }
}

/** From the Instagram bio and posts of @nexoragaming.official. */
const VENUE_PROFILE = {
  tagline: "Play Beyond Reality.",
  heroHeadline: "Play Beyond Reality.",
  heroSubline: "PS5 gaming, racing sim and multiplayer sessions in Koparkhairane, Navi Mumbai. See what is free and lock in your station before you leave home.",
  about:
    "Nexora Gaming is a PS5 gaming lounge in Koparkhairane, Navi Mumbai, with a racing sim and a multiplayer gaming experience built for playing together. Reserve a station online, bring your crew and walk straight in to play.\n\nCall or WhatsApp 80104 73827, or call 86984 75717.",
  phone: "+918010473827",
  whatsapp: "+918010473827",
};

async function seedLocation() {
  const existing = await db.location.findFirst({ where: { isPrimary: true } });
  if (existing) return existing;

  const location = await db.location.create({
    data: {
      slug: "kopar-khairane",
      name: "Nexora Gaming",
      // Street address as shown on the venue's Google Maps listing.
      addressLine: "Shop no 55, Sector 7",
      area: "Koparkhairane",
      postalCode: "400709",
      city: "Navi Mumbai",
      state: "Maharashtra",
      country: "India",
      timezone: "Asia/Kolkata",
      isPrimary: true,
      settings: {
        create: {
          businessName: "Nexora Gaming",
          ...VENUE_PROFILE,
          instagramUrl: "https://www.instagram.com/nexoragaming.official/",
          googleMapsUrl: "https://www.google.com/maps/place/Nexora+Gaming/",
        },
      },
    },
  });

  // Placeholder hours so the booking calendar works out of the box.
  // The owner must review these under Admin → Settings.
  await db.operatingHours.createMany({
    data: Array.from({ length: 7 }, (_, dayOfWeek) => ({
      locationId: location.id,
      dayOfWeek,
      opensAt: 10 * 60,
      closesAt: 23 * 60,
    })),
  });
  return location;
}

async function seedGenres() {
  const genres = ["Action", "Adventure", "Fighting", "Racing", "Shooter", "Sports", "Party", "Role-playing"];
  for (const [index, name] of genres.entries()) {
    const slug = name.toLowerCase().replace(/[^a-z]+/g, "-");
    await db.gameCategory.upsert({
      where: { slug },
      create: { name, slug, sortOrder: index },
      update: {},
    });
  }
}

async function seedAdmin() {
  const adminRole = await db.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
  const hasAdmin = await db.user.count({ where: { roleId: adminRole.id } });
  if (hasAdmin > 0) return null;

  const email = process.env.SEED_ADMIN_EMAIL?.toLowerCase().trim();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn("No admin created: set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env and run again.");
    return null;
  }
  if (password.length < 10) throw new Error("SEED_ADMIN_PASSWORD must be at least 10 characters.");

  await db.user.create({
    data: {
      email,
      passwordHash: hashPassword(password),
      roleId: adminRole.id,
      profile: { create: { fullName: process.env.SEED_ADMIN_NAME?.trim() || "Administrator" } },
    },
  });
  return email;
}

async function main() {
  await seedRoles();
  await seedLocation();
  await seedGenres();
  const admin = await seedAdmin();
  console.log("Seed complete.");
  if (admin) console.log(`Administrator created: ${admin} (sign in at /team-login)`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
