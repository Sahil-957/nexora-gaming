# Project architecture

## Shape of the application

One Next.js application serves three audiences from one PostgreSQL database.

| Area | Routes | Who | Rendering |
| --- | --- | --- | --- |
| Public site | `/`, `/games`, `/pricing`, `/contact` | Everyone | Static, refreshed when the admin changes data |
| Booking | `/book`, `/booking/[reference]` | Guests and customers | Static shell + live data per request |
| Customer account | `/login`, `/account` | Customers | Per request |
| Admin | `/admin/**` | Administrators | Per request |
| Staff | `/staff` | Staff and administrators | Per request |
| Team sign-in | `/team-login` | Admin and staff | Static shell |
| APIs | `/api/availability`, `/api/favourites`, `/api/bookings/[reference]/calendar`, `/admin/games/[id]/cover` | Browser | Per request |

## Folder map

```
prisma/
  schema.prisma            Data model
  migrations/              SQL, including hand-written integrity rules
  seed.ts                  Essential data (roles, location, admin)
  seed-demo.ts             Optional sample stations and games
scripts/
  db-start.ts              Local PostgreSQL for development
  test-booking.ts          Booking engine integration tests
  e2e.ts                   Real-browser end-to-end tests
src/
  proxy.ts                 Early redirect for visitors with no session cookie
  app/
    (site)/                Public pages, booking, login, account (shared header/footer)
    admin/                 Admin dashboard (own layout and navigation)
    staff/                 Staff floor view
    team-login/            Admin and staff sign-in
    api/                   Route handlers
  components/
    ui/                    shadcn/ui primitives
    shared/                Form helpers, status pills, empty states
    site/                  Public-site components (header, hero scene, game cover…)
    admin/                 Admin components (navigation, booking controls, forms)
    account/               Customer components
  lib/                     Framework-free helpers
    db.ts                  Prisma client
    time.ts                Time-zone maths and formatting
    pricing.ts             Price calculation (used by both UI preview and server)
    format.ts              Money, phone numbers, slugs
    action-state.ts        The result shape every form action returns
    auth/                  Sessions, passwords, one-time codes, permissions
  server/
    services/              Business logic and database reads
    actions/               Server actions: validate → authorise → call a service
  generated/prisma/        Generated Prisma client (not committed)
```

## Layering

```
Page or component
   └─ Server action (src/server/actions)      validates input with Zod, checks permission
        └─ Service (src/server/services)      business rules, transactions, audit log
             └─ Prisma → PostgreSQL           constraints are the final guard
```

Rules that are followed throughout:

- **Actions never trust the client.** Prices, booking times, statuses and ownership are recalculated or re-read on the server. The price shown in the booking wizard is a preview from the same `quote()` function the server uses.
- **Services hold the rules.** `bookings.ts` is the only place that creates or changes a booking, so online bookings, walk-ins and admin edits all obey the same rules.
- **Errors meant for people are a distinct type.** `BookingError` messages are safe to show; anything else is logged and replaced by a generic message.

## Booking and availability

- A booking is a station plus a time range (`startAt`, `endAt`, stored in UTC).
- **Availability is computed, never stored.** `getDayAvailability` takes the venue's opening hours for that weekday, steps through them in slot-sized intervals, and marks a start time unavailable if it has passed or overlaps an active booking on that station. Nothing is faked: an empty day shows every slot free, a full day shows none.
- **Double-booking is prevented twice.** The service checks for an overlap first so it can give a friendly message. The database then enforces it with an exclusion constraint (`Booking_no_overlap`), which is what protects against two people submitting at the same instant. The integration test fires eight simultaneous requests at one slot and exactly one succeeds.
- Active statuses hold a slot: `PENDING`, `CONFIRMED`, `CHECKED_IN`, `IN_PROGRESS`. Cancelling, a no-show or completing a session releases it.
- Booking lifecycle: `PENDING → CONFIRMED → CHECKED_IN → IN_PROGRESS → COMPLETED`, with `CANCELLED` and `NO_SHOW` as exits. Each transition checks the current status.
- Times are entered and shown in the venue's time zone (`Location.timezone`, default `Asia/Kolkata`). `src/lib/time.ts` converts between "a date and a time of day at the venue" and a UTC instant.

## Authentication and authorisation

- **Customers** sign in with a mobile number and a 6-digit one-time code. First sign-in creates the account. Codes are hashed, expire after 10 minutes, allow 5 attempts, and are limited to 5 requests per phone per hour.
- **Guests** book without an account. By default they verify their number with a code (configurable in settings). If that number later signs in, their guest bookings appear in the account.
- **Admin and staff** sign in with email and password (scrypt hashes). Repeated failures are throttled.
- **Sessions** are random tokens in an `httpOnly` cookie; only a SHA-256 hash is stored. Each request re-reads the user from the database, so suspending an account or changing a role takes effect at once.
- **Permissions** live in the database (`Role`, `Permission`, `RolePermission`), seeded from `src/lib/auth/permissions.ts`.
  - Pages call `requirePermission(...)`.
  - Every server action and route handler calls `assertPermission(...)` itself. Hiding a button is never the protection.
  - `src/proxy.ts` only gives a clean redirect when there is no cookie at all. It is not the security boundary.

| Capability | Customer | Staff | Admin |
| --- | --- | --- | --- |
| Book, manage own bookings | ✓ | | |
| View bookings, register walk-ins | | ✓ | ✓ |
| Check in, start, extend, end sessions | | ✓ | ✓ |
| Record counter payments, report a problem | | ✓ | ✓ |
| Confirm, cancel, reschedule, mark no-show | | | ✓ |
| Stations, games, pricing, customers, reports, settings, team | | | ✓ |

## Caching: how admin changes appear immediately

The app uses Next.js Cache Components.

- Public content is read through cached functions in `src/server/services/site.ts` (`getSite`, `getStations`, `getGames`, `getPricingItems`, `getTestimonials`). Each is tagged.
- Every admin mutation calls `updateTag` for the tags it affects. The next public request rebuilds from the database.
- Anything personal or time-sensitive (session, bookings, availability, dashboards) is never cached. It renders at request time inside a `<Suspense>` boundary.

Result: public pages are served as static HTML, yet a price change in the admin panel is visible to customers on their next page load. The end-to-end test verifies this for stations, prices, games and opening hours.

## Reports

`/admin/reports` (permission `reports.view`), with `src/server/services/reports.ts` behind it.

- `resolveRange` turns a preset or a from/to pair into a period in the venue's time zone (never past today, at most 366 days).
- `loadReportRows` reads the bookings that start in the period and the payments paid in it. `buildReport` is a pure function that turns those rows into every figure on the page, so the numbers can be tested without a browser (`npm run test:reports`).
- Periods up to 31 days are charted per day, up to 182 days per week, longer ones per month.
- `/admin/reports/export` returns the same rows as CSV. It checks the permission itself, leaves out phone numbers for anyone without `bookings.view`, neutralises spreadsheet formulas in free text, and writes an audit entry.
- Charts are plain HTML and CSS in `src/components/admin/report-charts.tsx`; no chart library. Each chart has a "View as table" twin. Chart blue is a data colour, kept apart from the violet used for actions.

## Design system

Defined in `src/app/globals.css`.

- Playful console theme, dark only, built on the venue's own purple-on-black (from its logo and lighting). Panels have thick rounded outlines.
- Colours: `volt` (Nexora violet) for actions and links, white for the main call to action, `sun` (poster yellow) for small labels, and the four gamepad face-button colours as accents: `success` green, `coral` red-pink, `signal` blue, `volt-soft` lilac. `grape` is for large coloured surfaces and `drop` (near-black) for outlines and hard "sticker" shadows.
- Fredoka for headings, Geist for text, Geist Mono for booking references, Orbitron (close to the logo lettering) for small labels.
- The logo is the venue's Instagram profile picture, `public/brand/nexora-logo.jpg` (150 px, also used as the browser icon). Replace the file with a higher-resolution original to sharpen it.
- Shared classes: `.btn` (chunky buttons that press down), `.panel`, `.sticker`, `.field-input`, `.eyebrow`, `.pixel-label`, `.display`, `.container-x`.
- The hero's gamepad and the triangle, circle, cross and square shapes are drawn in code in `src/components/site/hero-scene.tsx` as decoration. No Sony or PlayStation logos or artwork are used; "PS5" appears only as the name of the hardware on offer.
- Changing the whole palette means editing the token block at the top of `globals.css`.
- Motion is restrained and disabled under `prefers-reduced-motion`. The pointer-driven 3D hero is switched off on touch devices.
- No stock photography. The hero scene and game cover art are generated in code; uploaded covers replace the generated ones.

## Prepared for later phases

The schema and structure already allow these without restructuring:

- **Multiple locations** — stations, settings, hours and bookings all hang off `Location`.
- **Memberships and loyalty** — `PricingItem` has a `MEMBERSHIP` kind and a settings switch; bookings link to users, so points or plans can be added as new tables.
- **Tournaments** — `BookingParticipant` already models several people on one booking.
- **Online payments** — `Payment` has provider order and payment ids and a `RAZORPAY` method.
