# Nexora Gaming

Booking and operations platform for Nexora Gaming, a gaming lounge in Kopar Khairane, Navi Mumbai.

- **Customers** browse stations and games, see live availability and book a session, as a guest or with an account.
- **The owner** runs the business from an admin dashboard: stations, prices, games, bookings, customers, settings.
- **Staff** use a simpler floor view: today's bookings, walk-ins, check-in, start, extend and end sessions.

This is the first working milestone. See [docs/BUILD_PROGRESS.md](docs/BUILD_PROGRESS.md) for exactly what is built, what was tested and what is deliberately left for later.

## Stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui · PostgreSQL · Prisma 7 · Zod 4.

## Run it locally

Requires Node.js 22 or newer. PostgreSQL and Docker are **not** required: the project can run a real PostgreSQL server from `node_modules`.

```bash
npm install
cp .env.example .env        # then set SESSION_SECRET, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD

npm run db:start            # terminal 1: local PostgreSQL on port 54329 (leave running)

npm run db:deploy           # terminal 2: create the tables
npm run db:seed             # roles, location, default settings, first admin
npm run db:seed:demo        # OPTIONAL sample stations and games (see below)
npm run dev                 # http://localhost:3000
```

Already have PostgreSQL? Skip `db:start` and point `DATABASE_URL` at it.

| Where | URL | Sign in with |
| --- | --- | --- |
| Public site | `/` | — |
| Book a session | `/book` | guest, or customer account |
| Customer account | `/login` → `/account` | mobile number + one-time code |
| Admin dashboard | `/team-login` → `/admin` | `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` |
| Staff floor view | `/team-login` → `/staff` | a staff account created under Admin → Settings → Team |

### One-time codes in development

No SMS provider is connected yet. With `OTP_PROVIDER="dev"` the 6-digit code is shown on screen (and printed in the server log) so the flows can be used end to end. See [Going live](#going-live).

### Sample data

`npm run db:seed` creates **no** stations, games, prices, phone number or reviews, because those are facts about the real business that only the owner knows. The site shows honest empty states until they are entered in the admin panel.

`npm run db:seed:demo` adds four sample stations, eight sample games and a staff login (`staff@nexora.local` / `StaffDemo!2026`) so you can try everything immediately. **It is example data, not information about the real venue.** Do not run it against production. To start again from nothing, stop the database, delete `.data/`, and repeat the setup steps.

## First things the owner should do

Sign in at `/team-login`. The overview page lists what is still missing. In order:

1. **Settings** — add the phone number and street address, and **check the opening hours**. The seed sets 10:00 AM–11:00 PM every day as a placeholder only.
2. **Stations** — add each station with its capacity and hourly rate. A station without a rate can still be booked; customers see "Price at venue".
3. **Games** — add the catalogue and upload covers. Assign games to stations.
4. **Pricing & offers** — optional packages, offers and coupons.
5. **Settings → Team** — create staff accounts and change the admin password.

Changes appear on the public site immediately.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server (the database must be reachable during build) |
| `npm run db:start` | Local PostgreSQL for development |
| `npm run db:migrate` | Create and apply a migration after editing `prisma/schema.prisma` |
| `npm run db:deploy` | Apply existing migrations (use this in production) |
| `npm run db:seed` / `db:seed:demo` | Essential data / optional sample data |
| `npm run db:studio` | Browse the database |
| `npm run typecheck` / `npm run lint` | Static checks |
| `npm run test:booking` | Booking engine tests against the real database (28 checks) |
| `npm run test:reports` | Report figures checked against a known set of bookings and payments (42 checks) |
| `npm run test:e2e` | Real-browser tests of the whole app (60 checks). Needs the dev server, both seeds and `OTP_PROVIDER="dev"`. First time: `npx playwright install chromium` |

## Going live

These are not done yet and each one matters:

- **SMS provider.** Customer sign-in and guest verification need real SMS. Implement delivery in `src/lib/auth/otp.ts` (one function) for a provider such as MSG91 or Twilio, then set `OTP_PROVIDER`. Until then, production builds refuse to issue codes unless you explicitly allow dev mode.
- **Online payments.** Not implemented. Bookings are paid at the venue and recorded by staff. The `Payment` table and Razorpay environment variables are in place for the next phase.
- **Image uploads.** Game covers are saved to `public/uploads/` on the server's disk. That works on a single server or VPS. On serverless hosting (Vercel and similar) the disk is not persistent: swap the two functions in `src/server/services/admin-uploads.ts` for object storage first.
- **Database.** Use a managed PostgreSQL that supports the `btree_gist` extension, run `npm run db:deploy` and `npm run db:seed`, and set a strong `SESSION_SECRET`.
- **Real content.** Replace placeholder opening hours, add the phone number and address, and add real photography if you want it. The site currently uses no stock photos; all visuals are drawn in code.

## Documentation

- [docs/PROJECT_ARCHITECTURE.md](docs/PROJECT_ARCHITECTURE.md) — how the code is organised and why
- [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) — tables, relationships and integrity rules
- [docs/BUILD_PROGRESS.md](docs/BUILD_PROGRESS.md) — what is built, tested, assumed and still to do
