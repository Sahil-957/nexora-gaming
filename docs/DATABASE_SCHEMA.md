# Database schema

PostgreSQL, managed with Prisma. The model is in `prisma/schema.prisma`; the SQL, including rules Prisma cannot express, is in `prisma/migrations/`.

Conventions: text ids (cuid), all timestamps `timestamptz` in UTC, money as `decimal(10,2)`. A null price means "the owner has not set it", never zero.

## Entity overview

```
Role ──< RolePermission >── Permission
  │
  └──< User ──1 UserProfile
        ├──< Session
        ├──< FavouriteGame >── Game
        └──< Booking (as customer)        OtpChallenge (by phone)

Location ──1 BusinessSettings
   ├──< OperatingHours (7 rows)
   ├──< PricingItem
   └──< GamingStation ──< Console
            ├──< StationGame >── Game >── GameCategory
            ├──< MaintenanceRecord
            └──< Booking ──< BookingParticipant
                    ├──1 CheckIn
                    ├──< SessionLog
                    ├──< Payment
                    └──> Coupon

Testimonial      ContactMessage      AuditLog
```

## Tables

### Identity and access

| Table | Purpose | Notes |
| --- | --- | --- |
| `Role` | CUSTOMER, STAFF, ADMIN | `key` unique |
| `Permission` | One row per capability, e.g. `bookings.manage` | `key` unique |
| `RolePermission` | Which role has which permission | Composite primary key |
| `User` | Anyone who signs in | `phone` unique, `email` unique, `status`; must have a phone or an email |
| `UserProfile` | Name and internal notes | One per user |
| `Session` | Signed-in sessions | Stores a hash of the cookie token, with expiry |
| `OtpChallenge` | One-time codes | Hashed code, purpose, attempts, expiry |

### Business configuration

| Table | Purpose | Notes |
| --- | --- | --- |
| `Location` | The venue | Address, time zone, coordinates. Only one row can be primary |
| `BusinessSettings` | Brand text, contact details, booking rules | One per location |
| `OperatingHours` | Opening hours per weekday | Minutes after midnight; `closesAt` may exceed 1440 for closing after midnight |
| `PricingItem` | Packages, offers, memberships shown on the pricing page | `kind` distinguishes them |
| `Testimonial` | Customer reviews | Only published ones are shown |
| `ContactMessage` | Messages from the contact form | NEW or HANDLED |

### Stations and games

| Table | Purpose | Notes |
| --- | --- | --- |
| `GamingStation` | A bookable station | Capacity, players included in the rate, hourly rate, extra-player rate, status |
| `Console` | Hardware at a station | Platform, model, serial, controllers |
| `GameCategory` | Genres | |
| `Game` | Catalogue entry | Players, platform, cover, featured, available |
| `StationGame` | Which games are on which station | Composite primary key |
| `FavouriteGame` | A customer's saved games | Composite primary key |

Station `status` is AVAILABLE, MAINTENANCE or DISABLED. "Occupied" is not stored: a station is occupied when it has a booking with status IN_PROGRESS.

### Bookings and sessions

| Table | Purpose | Notes |
| --- | --- | --- |
| `Booking` | A reserved time on a station | Customer snapshot, time range, players, status, source, price snapshot, cancellation fields |
| `BookingParticipant` | People on a booking | The booker today; ready for groups and tournaments |
| `CheckIn` | Arrival record | One per booking |
| `SessionLog` | STARTED, EXTENDED, ENDED events | Who and when |

`Booking` stores the customer's name and phone directly, so guest and walk-in bookings need no account, and stores the rates at the time of booking, so later price changes do not rewrite history.

### Money

| Table | Purpose | Notes |
| --- | --- | --- |
| `Payment` | Money received for a booking | Method, status, who recorded it; provider ids for a future gateway |
| `Coupon` | Discount codes | Percent or fixed, limits, validity window, usage count |

### Operations

| Table | Purpose | Notes |
| --- | --- | --- |
| `MaintenanceRecord` | A reported problem and its resolution | Severity and status |
| `AuditLog` | Who did what, to which record, when | Powers the booking activity timeline and login throttling |

## Integrity rules enforced by the database

These are in the migration SQL and hold no matter what code writes to the database.

| Rule | How |
| --- | --- |
| **No overlapping active bookings on a station** | Exclusion constraint `Booking_no_overlap` over station and time range, for statuses PENDING, CONFIRMED, CHECKED_IN, IN_PROGRESS. Ranges are half-open, so 4–5 PM and 5–6 PM do not clash. Needs the `btree_gist` extension |
| Booking ends after it starts; duration and players are positive | Check constraints |
| Money is never negative | Check constraints on bookings, stations, payments |
| Station capacity and included players are at least 1 | Check constraint |
| Opening hours are valid | Check constraints on weekday and times |
| A game's maximum players is at least its minimum | Check constraint |
| Percentage coupons are at most 100 | Check constraint |
| A user has a phone or an email | Check constraint |
| Only one primary location | Partial unique index |
| A coupon cannot exceed its usage limit under concurrency | Atomic `UPDATE … WHERE usedCount < usageLimit` inside the booking transaction |

## Indexes

Chosen for the queries the app actually runs: bookings by station and time (availability, calendar), by status and time (dashboards), by customer and by phone (account, search); payments by status and paid time (revenue); audit log by record and by actor; sessions by token hash and expiry.

## Changing the schema

1. Edit `prisma/schema.prisma`.
2. `npm run db:migrate` to create and apply a migration.
3. If you need a rule Prisma cannot express, append SQL to the generated migration file before applying it (create it first with `npx prisma migrate dev --create-only`).
4. Deploy with `npm run db:deploy`.
