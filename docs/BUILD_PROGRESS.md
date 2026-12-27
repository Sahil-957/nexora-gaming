# Build progress

Status as of 27 December 2026: **first milestone complete and running locally.** Not yet deployed.

## What is built

### Customer side

| Feature | State |
| --- | --- |
| Home page: interactive hero, about, stations, featured games, how it works, pricing overview, testimonials (when published), location, hours, Instagram, footer | Built |
| Games catalogue with search, genre and player filters, favourites | Built |
| Pricing page: hourly rates per station, packages, offers, memberships (when enabled) | Built |
| Contact page: map, directions, hours, Instagram, phone and WhatsApp when set, contact form | Built |
| Booking: station → date → duration → players → live slots → price → details → confirmation | Built |
| Guest booking with phone verification; member booking | Built |
| Coupon codes at checkout | Built |
| Booking confirmation with reference, add-to-calendar file and directions | Built |
| Sign in / sign up with mobile one-time code (development mode) | Built |
| Account: profile, upcoming bookings, history, cancellation requests, payment history, favourites | Built |

### Admin

| Feature | State |
| --- | --- |
| Secure team sign-in, role-based access | Built |
| Overview: today's bookings and revenue, active sessions, free and occupied stations, upcoming bookings, recent transactions, setup reminders | Built |
| Stations: add, edit, status, hourly and extra-player rates, hardware list, assign games, maintenance records | Built |
| Bookings: list with search and filters, day calendar, detail page, confirm, cancel, reschedule, no-show, check-in, start, extend, end, record payment, activity timeline | Built |
| Walk-in bookings (start now or schedule) | Built |
| Games: add, edit, delete, genres, cover upload, featured and availability | Built |
| Pricing: packages, offers, memberships, coupons | Built |
| Customers: search, booking history, spending, notes, suspend | Built |
| Reports: revenue, bookings, hours, customers, cancellations, unpaid balances, payment methods, booking sources, station use, busiest times, top games, top customers, coupons; any period up to a year, compared with the period before; CSV export of bookings and payments | Built |
| Reviews and contact-message inbox | Built |
| Settings: business profile, contact, location, opening hours, booking rules, team accounts | Built |

### Staff

Floor view with live station board, today's bookings, check-in, start, extend, end, take payment, register walk-ins and report console problems. Staff cannot cancel, reschedule, or open any admin page.

### Foundation

19 requested entities plus supporting tables, migrations with database-level integrity rules, audit log, seed scripts, local PostgreSQL script, documentation.

## What was tested, and how

Run on 27 December 2026 against the local database with the demo seed.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passes |
| `npm run lint` | Passes |
| `npm run build` (production build) | Passes |
| `npm run test:booking` — booking engine against the real database | 28 of 28 pass |
| `npm run test:reports` — report figures against a known data set in the real database | 42 of 42 pass |
| `npm run test:e2e` — real Chromium browser, desktop and mobile | 60 of 60 pass, no browser console errors |

What those tests cover, mapped to the requested test list:

| Requested | Covered by |
| --- | --- |
| Customer registration and login | Browser: register with OTP, wrong code rejected, sign-out |
| Station availability | Browser: a booked slot becomes unselectable for other visitors; closing a weekday in settings closes it for booking |
| Booking creation | Browser: member booking and guest booking with phone verification; guest cannot confirm without the code. Engine: price calculation, references |
| Double-booking prevention | Engine: identical and partial overlaps rejected; a direct database insert is rejected by the constraint; 8 simultaneous requests for one slot produce exactly 1 booking; back-to-back bookings allowed |
| Admin booking management | Browser: find booking, decline a cancellation request, reschedule to another station, cancel with reason. Engine: reschedule re-pricing, cancel frees the slot |
| Walk-in booking | Browser: walk-in that starts immediately; a second walk-in on an occupied station is refused |
| Session start and end | Browser: staff extend, take payment and end a session; activity timeline and revenue update. Engine: full lifecycle and invalid transitions |
| Role permissions | Browser: customers and signed-out visitors cannot reach admin or staff pages; staff are redirected away from every admin page and are not offered admin-only actions; wrong password rejected |
| Mobile responsiveness | Browser at 390 px: every public page, the booking flow, admin and staff pages render with no horizontal overflow; mobile menu works. Screenshots reviewed by eye |
| Reports (added after the first milestone) | Data: every headline figure, daily and weekly grouping, payment methods, sources, station share of open hours, a session that crosses midnight, new versus returning customers, period handling, CSV escaping. Browser: today's walk-in and payment appear, custom period, table view, empty period, CSV downloads, staff refused |
| Admin changes reflect immediately | Browser: new station, price change, deletion, new game and opening-hours change all visible on the public site on the next load |

### Built but not exercised by an automated test

These screens load without errors in the browser test, and their code was reviewed, but their save actions were **not** driven end to end:

- Pricing items and coupon management screens (coupon *redemption* is tested in the engine tests)
- Game cover upload
- Team member creation, deactivation and password reset
- Customer notes and suspend
- Testimonials, and marking contact messages handled
- Station hardware list, game assignment and maintenance records
- Applying a coupon through the booking wizard UI

Worth a manual pass before launch.

## Assumptions made

Business details were first unreadable from the supplied links. On 27 December 2026 the venue's public Instagram profile (@nexoragaming.official) and its Google Maps listing became readable, and these real details are now used:

- **From Instagram:** the name, the logo (profile picture), the tagline "Play Beyond Reality.", "PS5 Gaming | Racing Sim", "Multiplayer Gaming Experience", the area spelling "Koparkhairane", the phone numbers 80104 73827 (also WhatsApp) and 86984 75717, and the WWE 2K26 Tag Team Showdown notice (3 January 2027, ₹99 per player).
- **From the Google Maps listing:** the street address, Shop no 55, Sector 7, 400709. The owner should confirm it.
- **Games the venue has promoted** (WWE 2K26, Grand Theft Auto V and VI, Uncharted 4) are in the sample catalogue and featured.
- **Still not known, so not invented:** prices, the number of stations, the full game list, opening hours and reviews. The stations, rates and remaining games shown locally are samples from the opt-in demo seed.
- **The second phone number** has no field of its own yet; it appears in the About text.
- **Opening hours:** seeded as 10:00 AM–11:00 PM daily, purely so the booking calendar works. The admin overview reminds the owner to review them.
- **Location:** the map is embedded by searching for the business name and area.
- **Booking rules (editable in settings):** 30-minute slots, 1 to 4 hour sessions, bookable up to 14 days ahead, guests verify their phone.
- **Phone numbers** are Indian mobile numbers (+91, 10 digits).
- **Cancellations:** customers request, the venue decides. This keeps refund and late-cancellation policy with the owner.
- **Payment:** at the venue, recorded by staff. No online payment is offered or implied.
- **Reports:** revenue is money actually received, counted on the day it was paid; bookings are counted in the period the session starts; cancelled and no-show bookings are left out of bookings, hours and billed value. Station use is measured against the opening hours currently saved in settings, so changing the hours changes past percentages. The page explains these rules under "How these numbers are calculated".
- **Pricing model:** hourly rate per station, optional per-hour charge for players beyond the number included.
- **Visuals:** no stock photos were used, since none could be verified as relevant or licensed. The hero and game covers are drawn in code; uploaded covers replace generated ones. The two reference reels could only be read as captions ("interactive 3D website"), so the landing page follows that direction rather than copying a specific design.
- **Brand colours and theme:** the real brand palette could not be read. The first version used a restrained violet-on-black look; at the owner's request it became playful and PS5-themed: the venue's own purple on black, console white, chunky press-down buttons and the four gamepad shapes and colours. Colours are defined in one place (`src/app/globals.css`).

Technical decisions:

- **Prisma 7.10** (CLI and client pinned together; the newer v8 CLI is a different tool and was not adopted).
- **Sessions and OTP are implemented in-house** (about 250 lines) rather than adding an auth library, because phone OTP with guest verification is the whole requirement.
- **Local PostgreSQL via `embedded-postgres`**, because the development machine had neither PostgreSQL nor Docker. It is a real PostgreSQL server, so the same constraints run locally and in production.
- **Sample data is a separate opt-in seed**, so production never contains invented business facts.

## Not built yet

Deliberately out of the first milestone, as the brief asked:

- **Online payments (Razorpay).** Schema and environment variables only.
- **Real SMS delivery.** One function to implement in `src/lib/auth/otp.ts`.
- **Email or SMS booking confirmations.**
- **Tournaments, loyalty, memberships as purchasable plans, multi-location UI, social features, recommendations.** The schema leaves room for them.
- **Month view in the booking calendar** (day view is built).
- **Object storage for uploads** (needed on serverless hosting).
- **Automated tests in CI.** The two test scripts run locally.

## Suggested next steps

1. Owner enters real business details and reviews opening hours.
2. Connect an SMS provider and test sign-in with real phones.
3. Manual pass over the admin screens listed as not exercised.
4. Choose hosting; move uploads to object storage if serverless.
5. Razorpay checkout with webhook verification.
