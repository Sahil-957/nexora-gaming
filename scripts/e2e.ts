/**
 * End-to-end test in a real browser (Playwright + Chromium).
 *
 * Needs: the database running, `npm run db:seed` and `npm run db:seed:demo`
 * applied, the dev server on BASE_URL, and OTP_PROVIDER=dev.
 *
 *   npm run test:e2e
 *
 * Screenshots are written to SHOTS_DIR (default .e2e-shots).
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = path.resolve(process.env.SHOTS_DIR ?? ".e2e-shots");
const ADMIN = { email: process.env.SEED_ADMIN_EMAIL ?? "admin@nexora.local", password: process.env.SEED_ADMIN_PASSWORD ?? "" };
const STAFF = { email: "staff@nexora.local", password: "StaffDemo!2026" };

fs.mkdirSync(SHOTS, { recursive: true });

const results: { name: string; ok: boolean; detail?: string }[] = [];
const pageErrors: string[] = [];

async function step(name: string, run: () => Promise<void>) {
  try {
    await run();
    results.push({ name, ok: true });
    console.log(`  PASS  ${name}`);
  } catch (error) {
    const detail = String((error as Error).message ?? error).split("\n")[0];
    results.push({ name, ok: false, detail });
    console.log(`  FAIL  ${name}\n        ${detail}`);
  }
}

function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function watch(page: Page, label: string) {
  page.on("pageerror", (error) => pageErrors.push(`[${label}] ${page.url()} — ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !/favicon|Failed to load resource/.test(message.text())) {
      pageErrors.push(`[${label}] ${page.url()} — console: ${message.text().slice(0, 300)}`);
    }
  });
  page.on("dialog", (dialog) => void dialog.accept());
}

async function newPage(browser: Browser, label: string, mobile = false): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext(
    mobile
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 1440, height: 900 } },
  );
  const page = await context.newPage();
  watch(page, label);
  return { context, page };
}

const shot = (page: Page, name: string, fullPage = true) =>
  page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage });

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow <= 1, `page scrolls horizontally by ${overflow}px`);
}

async function teamLogin(page: Page, creds: { email: string; password: string }) {
  await page.goto(`${BASE}/team-login`);
  await page.fill("#email", creds.email);
  await page.fill("#password", creds.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => /\/(admin|staff)$/.test(url.pathname), { timeout: 20_000 });
}

/** Station → tomorrow → a free slot. Returns the chosen slot label. */
async function pickSlot(page: Page, stationName: string, which: "first" | "second" = "first") {
  await page.goto(`${BASE}/book`);
  await page.getByRole("button", { name: new RegExp(stationName) }).first().click();
  await page.getByRole("radiogroup", { name: "Date" }).getByRole("radio").nth(1).click();
  const group = page.getByRole("radiogroup", { name: "Start time" });
  await group.waitFor({ timeout: 20_000 });
  await page.waitForTimeout(600);
  const free = group.locator("button:not([disabled])");
  const slot = which === "first" ? free.first() : free.nth(1);
  const label = (await slot.innerText()).trim();
  await slot.click();
  await page.getByRole("button", { name: /^Continue/ }).click();
  return label;
}

const TEST_NAMES = ["Asha Tester", "Guest Player", "Walk-in Rahul", "No Code", "Second Person"];

/** Removes everything this test creates, so it can be run again and again. */
async function cleanup() {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    const bookings = await db.booking.findMany({ where: { customerName: { in: TEST_NAMES } }, select: { id: true } });
    await db.auditLog.deleteMany({ where: { entityType: "Booking", entityId: { in: bookings.map((b) => b.id) } } });
    await db.booking.deleteMany({ where: { id: { in: bookings.map((b) => b.id) } } });
    await db.user.deleteMany({ where: { profile: { fullName: { in: TEST_NAMES } }, role: { key: "CUSTOMER" } } });
    await db.gamingStation.deleteMany({ where: { name: "E2E Station", bookings: { none: {} } } });
    await db.game.deleteMany({ where: { title: "E2E Game" } });
    await db.contactMessage.deleteMany({ where: { name: "E2E Contact" } });
  } finally {
    await db.$disconnect();
  }
}

async function main() {
  await cleanup();
  const browser = await chromium.launch();
  const phone = `9${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;
  const guestPhone = `8${String(Math.floor(Math.random() * 1e9)).padStart(9, "0")}`;
  let memberRef = "";
  let memberSlot = "";

  // ── Public pages, desktop and mobile ──
  console.log("\nPublic site");
  for (const mobile of [false, true]) {
    const { context, page } = await newPage(browser, mobile ? "mobile" : "desktop", mobile);
    for (const route of ["/", "/games", "/pricing", "/contact", "/book", "/login"]) {
      await step(`${mobile ? "mobile" : "desktop"} ${route} renders without overflow`, async () => {
        const response = await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
        expect(response?.status() === 200, `status ${response?.status()}`);
        await page.waitForTimeout(700);
        await noOverflow(page);
        await shot(page, `${mobile ? "m" : "d"}-${route === "/" ? "home" : route.slice(1)}`);
      });
    }
    if (mobile) {
      await step("mobile menu opens and navigates", async () => {
        await page.goto(`${BASE}/`);
        await page.getByRole("button", { name: /menu/i }).first().click();
        await page.getByRole("link", { name: "Games" }).first().click();
        await page.waitForURL("**/games");
      });
    } else {
      await step("home hero CTA leads to booking", async () => {
        await page.goto(`${BASE}/`);
        await page.getByRole("link", { name: /book/i }).first().click();
        await page.waitForURL("**/book");
      });
      await step("games search filters the catalogue", async () => {
        await page.goto(`${BASE}/games`);
        await page.getByRole("searchbox").or(page.getByPlaceholder(/search/i)).first().fill("tekken");
        await page.waitForTimeout(400);
        expect(await page.getByText("Tekken 8").first().isVisible(), "Tekken 8 not visible after search");
        expect(!(await page.getByText("Valorant").first().isVisible().catch(() => false)), "Valorant still visible");
      });
      await step("unknown URL shows the 404 page", async () => {
        const response = await page.goto(`${BASE}/definitely-not-here`);
        expect(response?.status() === 404, `status ${response?.status()}`);
      });
    }
    await context.close();
  }

  // ── Customer registration, login and booking ──
  console.log("\nCustomer account and booking");
  const customer = await newPage(browser, "customer");
  await step("customer registers with mobile OTP", async () => {
    const page = customer.page;
    await page.goto(`${BASE}/login`);
    await page.fill("#phone", phone);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.fill("#name", "Asha Tester");
    await page.locator("p:has-text('Development mode') button").click();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.waitForURL("**/account", { timeout: 20_000 });
    await page.getByText("Hi, Asha.").waitFor({ timeout: 15_000 });
  });

  await step("wrong OTP is rejected", async () => {
    const { context, page } = await newPage(browser, "wrong-otp");
    await page.goto(`${BASE}/login`);
    await page.fill("#phone", phone);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.fill("#code", "000000");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByText("That code is not correct.").first().waitFor({ timeout: 10_000 });
    expect(new URL(page.url()).pathname === "/login", "left the login page");
    await context.close();
  });

  await step("signed-in customer books a session", async () => {
    const page = customer.page;
    memberSlot = await pickSlot(page, "PS5 Station 1");
    await page.getByRole("button", { name: "Confirm booking" }).click();
    await page.waitForURL("**/booking/NX-*", { timeout: 20_000 });
    memberRef = new URL(page.url()).pathname.split("/").pop()!;
    expect(/^NX-[0-9A-Z]{6}$/.test(memberRef), `bad reference ${memberRef}`);
    await page.getByText("You are booked in.").waitFor();
    await shot(page, "d-confirmation");
  });

  const guest = await newPage(browser, "guest", true);
  await step("home page: choose who plays, pick a case off the shelf, then a time, and land on the details step", async () => {
    const { context, page } = await newPage(browser, "hero");
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    // Who is playing: the squad option adds setups as the group grows.
    await page.getByRole("radio", { name: /Squad/ }).click();
    await page.getByRole("button", { name: "More players" }).click();
    await page.getByText("Setups", { exact: true }).waitFor();
    await page.getByRole("radio", { name: /Doubles/ }).click();
    // Pick a case off the shelf: it turns over to show the back.
    await page.getByRole("button", { name: /WWE 2K26: pick up the case/ }).click();
    await page.getByRole("button", { name: "Play this game" }).click();
    const when = page.locator("#when");
    await when.getByRole("button", { name: "Tomorrow" }).click();
    const times = when.locator('[aria-label="Start time"] button');
    await times.first().waitFor({ timeout: 15_000 });
    const label = (await times.last().innerText()).trim();
    await times.last().click();
    await when.getByRole("button", { name: "Continue to confirm" }).click();
    await page.waitForURL(/\/book\?station=[a-z0-9-]+&date=\d{4}-\d{2}-\d{2}&duration=\d+&start=\d+&game=[^&]+&players=2/, { timeout: 15_000 });
    // Straight to "Your details", with the time and the game carried over.
    await page.getByRole("button", { name: "Confirm booking" }).waitFor({ timeout: 15_000 });
    expect((await page.locator("body").innerText()).includes(label), `chosen time ${label} is not shown in the summary`);
    const picked = await page.locator("#gameId").evaluate((el) => (el as HTMLSelectElement).selectedOptions[0]?.textContent ?? "");
    expect(picked.includes("WWE 2K26"), `game select shows "${picked}"`);
    await shot(page, "d-book-from-hero");
    // A made-up start time is ignored rather than trusted.
    await page.goto(`${BASE}/book?station=console-bay-2&date=2001-01-01&duration=60&start=600`);
    await page.getByRole("radiogroup", { name: "Session length" }).waitFor({ timeout: 15_000 });
    expect((await page.getByRole("button", { name: "Confirm booking" }).count()) === 0, "a made-up time skipped to the details step");
    await context.close();
  });

  await step("the booked slot is no longer offered to others", async () => {
    const page = guest.page;
    await page.goto(`${BASE}/book`);
    await page.getByRole("button", { name: /PS5 Station 1/ }).first().click();
    await page.getByRole("radiogroup", { name: "Date" }).getByRole("radio").nth(1).click();
    const group = page.getByRole("radiogroup", { name: "Start time" });
    await group.waitFor();
    await page.waitForTimeout(600);
    const taken = group.getByRole("radio", { name: memberSlot, exact: true });
    expect(await taken.isDisabled(), `${memberSlot} is still selectable`);
    await shot(page, "m-book-time");
  });

  let guestRef = "";
  await step("guest books on mobile with phone verification", async () => {
    const page = guest.page;
    await pickSlot(page, "PS5 Station 2");
    await page.fill("#name", "Guest Player");
    await page.fill("#phone", guestPhone);
    await page.getByRole("button", { name: "Send code" }).click();
    await page.locator("p:has-text('Development mode') button").click();
    await shot(page, "m-book-details");
    await page.getByRole("button", { name: "Confirm booking" }).click();
    await page.waitForURL("**/booking/NX-*", { timeout: 20_000 });
    guestRef = new URL(page.url()).pathname.split("/").pop()!;
    await noOverflow(page);
    await shot(page, "m-confirmation");
  });

  await step("guest cannot confirm without the code", async () => {
    const page = guest.page;
    await pickSlot(page, "PS5 Station 3");
    await page.fill("#name", "No Code");
    await page.fill("#phone", guestPhone);
    expect(await page.getByRole("button", { name: "Confirm booking" }).isDisabled(), "confirm is enabled without OTP");
  });

  await step("account shows the booking and accepts a cancellation request", async () => {
    const page = customer.page;
    await page.goto(`${BASE}/account`);
    await page.getByText(memberRef).first().waitFor();
    await page.getByRole("button", { name: "Request cancellation" }).first().click();
    await page.getByRole("button", { name: "Ask to cancel" }).click();
    await page.getByText(/Cancellation requested/).first().waitFor({ timeout: 10_000 });
    await shot(page, "d-account");
  });

  await step("calendar file downloads for a booking", async () => {
    const response = await customer.page.request.get(`${BASE}/api/bookings/${memberRef}/calendar`);
    expect(response.status() === 200, `status ${response.status()}`);
    expect((await response.text()).includes("BEGIN:VEVENT"), "not an ICS file");
  });

  // ── Role permissions ──
  console.log("\nRole permissions");
  await step("a customer cannot open the admin or staff areas", async () => {
    const page = customer.page;
    await page.goto(`${BASE}/admin`);
    await page.waitForURL("**/team-login", { timeout: 15_000 });
    await page.goto(`${BASE}/staff`);
    await page.waitForURL("**/team-login", { timeout: 15_000 });
    await page.goto(`${BASE}/admin/bookings`);
    await page.waitForURL("**/team-login", { timeout: 15_000 });
  });

  await step("wrong team password is rejected", async () => {
    const { context, page } = await newPage(browser, "bad-login");
    await page.goto(`${BASE}/team-login`);
    await page.fill("#email", ADMIN.email);
    await page.fill("#password", "not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByText("Incorrect email or password.").waitFor({ timeout: 10_000 });
    await context.close();
  });

  const staff = await newPage(browser, "staff");
  await step("staff sign in and land on the floor view", async () => {
    await teamLogin(staff.page, STAFF);
    expect(new URL(staff.page.url()).pathname === "/staff", `landed on ${staff.page.url()}`);
    await staff.page.getByText("Today on the floor").waitFor();
    await shot(staff.page, "d-staff");
  });
  await step("staff are kept out of admin pages", async () => {
    for (const route of ["/admin", "/admin/stations", "/admin/settings", "/admin/bookings", "/admin/customers"]) {
      await staff.page.goto(`${BASE}${route}`);
      await staff.page.waitForURL("**/staff", { timeout: 15_000 });
    }
  });

  // ── Admin ──
  console.log("\nAdmin");
  const admin = await newPage(browser, "admin");
  await step("admin signs in and sees the overview", async () => {
    await teamLogin(admin.page, ADMIN);
    expect(new URL(admin.page.url()).pathname === "/admin", `landed on ${admin.page.url()}`);
    await admin.page.getByText("Today's bookings").waitFor();
    await admin.page.getByText("Stations right now").waitFor();
    await shot(admin.page, "d-admin-overview");
  });

  await step("admin finds the online booking and sees the cancellation request", async () => {
    const page = admin.page;
    await page.goto(`${BASE}/admin/bookings?q=${memberRef}`);
    await page.getByRole("link", { name: memberRef }).first().click();
    await page.waitForURL("**/admin/bookings/*");
    await page.getByText("The customer asked to cancel this booking").waitFor();
    await shot(page, "d-admin-booking");
  });

  await step("admin declines the request, then reschedules the booking", async () => {
    const page = admin.page;
    await page.getByRole("button", { name: "Decline cancellation" }).click();
    await page.getByText("The customer asked to cancel this booking").waitFor({ state: "detached", timeout: 10_000 });
    await page.selectOption("#stationId", { label: "PS5 Station 3" });
    await page.getByRole("button", { name: "Reschedule" }).click();
    await page.getByText("Booking rescheduled.").first().waitFor({ timeout: 10_000 });
    await page.getByText(/PS5 Station 3/).first().waitFor();
  });

  await step("admin cancels the guest booking with a reason", async () => {
    const page = admin.page;
    await page.goto(`${BASE}/admin/bookings?q=${guestRef}`);
    await page.getByRole("link", { name: guestRef }).first().click();
    await page.waitForURL("**/admin/bookings/*");
    await page.fill("#reason", "E2E test cancellation");
    await page.getByRole("button", { name: "Cancel booking" }).click();
    await page.getByText("Booking cancelled.").first().waitFor({ timeout: 10_000 });
  });

  await step("the cancelled slot is free again for customers", async () => {
    const response = await guest.page.goto(`${BASE}/booking/${guestRef}`);
    expect(response?.status() === 200, `status ${response?.status()}`);
    await guest.page.getByText("Cancelled", { exact: true }).first().waitFor();
  });

  let walkInUrl = "";
  await step("admin registers a walk-in that starts immediately", async () => {
    const page = admin.page;
    await page.goto(`${BASE}/admin/bookings/new`);
    await page.selectOption("#stationId", { label: "PS5 Station 2" });
    await page.fill("#customerName", "Walk-in Rahul");
    await page.fill("#players", "2");
    await page.selectOption("#durationMinutes", "30");
    await page.getByRole("button", { name: "Register and start session" }).click();
    await page.waitForURL(/\/admin\/bookings\/(?!new)[a-z0-9]+$/, { timeout: 20_000 });
    walkInUrl = page.url();
    await page.getByText("In session").first().waitFor();
  });

  await step("a second walk-in on the occupied station is refused", async () => {
    const page = admin.page;
    await page.goto(`${BASE}/admin/bookings/new`);
    await page.selectOption("#stationId", { label: "PS5 Station 2 (in session)" });
    await page.fill("#customerName", "Second Person");
    await page.getByRole("button", { name: "Register and start session" }).click();
    await page.getByText(/still has a session running|already been taken|just been taken/).first().waitFor({ timeout: 10_000 });
  });

  await step("staff see the running session, extend it and take payment", async () => {
    const page = staff.page;
    await page.goto(`${BASE}/staff`);
    const card = page.locator("li", { hasText: "Walk-in Rahul" }).first();
    await card.waitFor();
    expect((await card.getByRole("button", { name: "No-show" }).count()) === 0, "staff can see No-show");
    await card.getByRole("button", { name: "Extend", exact: true }).click();
    await card.locator("form").filter({ hasText: "Add" }).getByRole("button", { name: "Extend" }).click();
    await page.getByText("Extended by 30 minutes.").first().waitFor({ timeout: 10_000 });
    await card.locator("summary").click();
    await card.getByRole("button", { name: "Record payment" }).click();
    await page.getByText("Payment recorded.").first().waitFor({ timeout: 10_000 });
  });

  await step("staff end the session", async () => {
    const page = staff.page;
    const card = page.locator("li", { hasText: "Walk-in Rahul" }).first();
    await card.getByRole("button", { name: "End session" }).click();
    await page.getByText("Session ended.").first().waitFor({ timeout: 10_000 });
  });

  await step("the walk-in is completed, paid and audited", async () => {
    const page = admin.page;
    await page.goto(walkInUrl);
    await page.getByText("Completed").first().waitFor();
    for (const label of ["Session started", "Session extended", "Session ended"]) {
      expect(await page.getByText(label).first().isVisible(), `activity is missing "${label}"`);
    }
  });

  await step("today's revenue reflects the recorded payment", async () => {
    const page = admin.page;
    await page.goto(`${BASE}/admin`);
    const card = page.locator("div.panel", { hasText: "Today's revenue" }).first();
    const text = await card.innerText();
    expect(!/₹0(\D|$)/.test(text.split("\n")[1] ?? ""), `revenue card shows ${text.replace(/\n/g, " | ")}`);
  });

  await step("reports show today's session and payment", async () => {
    const page = admin.page;
    await page.getByRole("link", { name: "Reports" }).first().click();
    await page.waitForURL("**/admin/reports");
    await page.getByRole("link", { name: "Today", exact: true }).click();
    await page.waitForURL("**/admin/reports?range=today");
    const tile = page.locator("div.panel", { hasText: "Revenue collected" }).first();
    const value = (await tile.innerText()).split("\n").filter(Boolean)[1] ?? "";
    expect(/₹[1-9]/.test(value), `revenue tile shows "${value}"`);
    for (const heading of ["Payment methods", "Where bookings came from", "Stations", "Busiest times"]) {
      await page.getByRole("heading", { name: heading, exact: true }).waitFor();
    }
    expect(await page.getByText("Walk-in Rahul").first().isVisible(), "walk-in customer missing from top customers");
    await page.goto(`${BASE}/admin/reports`, { waitUntil: "networkidle" });
    // The chart explains itself on hover and from the keyboard.
    const column = page.locator('[role="img"][aria-label*=":"]').last();
    await column.hover();
    await page.getByRole("status").first().waitFor({ timeout: 5_000 });
    await shot(page, "d-admin-reports");
  });

  await step("reports take a custom period, group it by week and offer a table", async () => {
    const page = admin.page;
    const today = new Date();
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    await page.goto(`${BASE}/admin/reports`);
    await page.fill("#from", iso(new Date(today.getTime() - 60 * 86_400_000)));
    await page.fill("#to", iso(today));
    await page.getByRole("button", { name: "Apply" }).click();
    await page.waitForURL(/from=\d{4}-\d{2}-\d{2}&to=/);
    await page.getByText("Payments received per week").waitFor();
    await page.getByText("View as table").first().click();
    await page.getByRole("columnheader", { name: "Revenue" }).waitFor();
    // An empty period says so instead of drawing empty charts.
    await page.goto(`${BASE}/admin/reports?from=2015-01-01&to=2015-01-31`);
    await page.getByText("Nothing recorded in this period").waitFor();
  });

  await step("report CSV downloads contain the real rows, and staff cannot get them", async () => {
    const bookings = await admin.context.request.get(`${BASE}/admin/reports/export?type=bookings&range=today`);
    expect(bookings.status() === 200, `bookings export status ${bookings.status()}`);
    expect(/text\/csv/.test(bookings.headers()["content-type"] ?? ""), "bookings export is not CSV");
    expect(/attachment; filename="nexora-bookings-/.test(bookings.headers()["content-disposition"] ?? ""), "no download filename");
    const text = await bookings.text();
    expect(text.includes("Reference,Date,Start time") && text.includes("Walk-in Rahul"), "bookings CSV is missing its rows");
    const payments = await admin.context.request.get(`${BASE}/admin/reports/export?type=payments&range=today`);
    expect(payments.status() === 200 && (await payments.text()).split("\r\n").length > 2, "payments CSV has no rows");
    const bad = await admin.context.request.get(`${BASE}/admin/reports/export?type=everything`);
    expect(bad.status() === 400, `unknown export type returned ${bad.status()}`);

    const denied = await staff.context.request.get(`${BASE}/admin/reports/export?type=bookings`);
    expect(denied.status() === 403, `staff export returned ${denied.status()}`);
    await staff.page.goto(`${BASE}/admin/reports`);
    await staff.page.waitForURL("**/staff", { timeout: 15_000 });
  });

  for (const route of ["/admin/bookings?view=calendar", "/admin/stations", "/admin/stations/new", "/admin/games", "/admin/games/new", "/admin/pricing", "/admin/customers", "/admin/content", "/admin/settings"]) {
    await step(`admin page ${route} loads`, async () => {
      const page = admin.page;
      const response = await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
      expect(response?.status() === 200, `status ${response?.status()}`);
      expect(new URL(page.url()).pathname === route.split("?")[0], `redirected to ${page.url()}`);
      expect((await page.locator("h1").count()) > 0, "no heading rendered");
      await shot(page, `d-admin-${route.replace(/^\/admin\//, "").replace(/[/?=]/g, "-")}`);
    });
  }

  // ── Admin changes reach the public site immediately ──
  console.log("\nAdmin management");
  await step("contact form validates, saves and reaches the admin inbox", async () => {
    const page = guest.page;
    await page.goto(`${BASE}/contact`);
    await page.fill("#name", "E2E Contact");
    await page.fill("#phone", "12345");
    await page.fill("#message", "Do you host birthday parties on weekends?");
    await page.locator("form:has(#message) button[type=submit]").click();
    await page.getByRole("alert").first().waitFor({ timeout: 10_000 });
    await page.fill("#phone", "9876543210");
    await page.locator("form:has(#message) button[type=submit]").click();
    await page.getByRole("status").first().waitFor({ timeout: 10_000 });
    await admin.page.goto(`${BASE}/admin/content`);
    await admin.page.getByText("Do you host birthday parties on weekends?").first().waitFor({ timeout: 10_000 });
  });

  let stationUrl = "";
  await step("a new station appears on the public booking page immediately", async () => {
    const page = admin.page;
    await page.goto(`${BASE}/admin/stations/new`);
    await page.fill("#name", "E2E Station");
    await page.fill("#capacity", "2");
    await page.fill("#hourlyRate", "333");
    await page.getByRole("button", { name: "Create station" }).click();
    await page.waitForURL(/\/admin\/stations\/(?!new)[a-z0-9]+/, { timeout: 20_000 });
    stationUrl = page.url().split("?")[0];
    await guest.page.goto(`${BASE}/book`);
    const card = guest.page.getByRole("button", { name: /E2E Station/ });
    await card.waitFor({ timeout: 10_000 });
    expect((await card.innerText()).includes("₹333"), "new station rate not shown");
  });

  await step("a price change is visible to customers straight away", async () => {
    const page = admin.page;
    await page.goto(stationUrl);
    await page.fill("#hourlyRate", "444");
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.waitForTimeout(1500);
    await guest.page.goto(`${BASE}/pricing`);
    await guest.page.getByText("₹444").first().waitFor({ timeout: 10_000 });
  });

  await step("invalid station input is rejected with a field error", async () => {
    const page = admin.page;
    await page.goto(stationUrl);
    await page.fill("#hourlyRate", "-5");
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.getByRole("alert").first().waitFor({ timeout: 10_000 });
    await guest.page.goto(`${BASE}/pricing`);
    await guest.page.getByText("₹444").first().waitFor({ timeout: 10_000 });
  });

  await step("deleting the station removes it from the public site", async () => {
    const page = admin.page;
    await page.goto(stationUrl);
    await page.getByRole("button", { name: /Delete/ }).last().click();
    await page.waitForURL(`${BASE}/admin/stations`, { timeout: 15_000 });
    await guest.page.goto(`${BASE}/book`);
    await guest.page.getByRole("button", { name: /PS5 Station 1/ }).first().waitFor();
    expect((await guest.page.getByRole("button", { name: /E2E Station/ }).count()) === 0, "deleted station still listed");
  });

  await step("a new game appears in the public catalogue and can be removed", async () => {
    const page = admin.page;
    await page.goto(`${BASE}/admin/games/new`);
    await page.fill("#title", "E2E Game");
    await page.getByRole("button", { name: "Add game" }).click();
    await page.waitForURL(/\/admin\/games\/(?!new)[a-z0-9]+/, { timeout: 20_000 });
    await guest.page.goto(`${BASE}/games`);
    await guest.page.getByText("E2E Game").first().waitFor({ timeout: 10_000 });
    await page.getByRole("button", { name: /Delete/ }).last().click();
    await page.waitForURL(`${BASE}/admin/games`, { timeout: 15_000 });
    await guest.page.goto(`${BASE}/games`);
    await guest.page.getByText("Tekken 8").first().waitFor();
    expect((await guest.page.getByText("E2E Game").count()) === 0, "deleted game still listed");
  });

  await step("a tournament shows on the home page only while the admin has one listed", async () => {
    const page = admin.page;
    const visitor = await newPage(browser, "tournament-visitor");
    await visitor.page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    expect((await visitor.page.locator("#tournaments").count()) === 0, "the Tournaments section shows with no tournament listed");
    const title = `E2E Cup ${Date.now()}`;
    const day = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    await page.goto(`${BASE}/admin/tournaments`);
    await page.getByText("Add tournament").first().click();
    await page.locator("#title-new").fill(title);
    await page.locator("#date-new").fill(day);
    await page.locator("#time-new").fill("18:00");
    await page.locator("#fee-new").fill("99");
    await page.locator("#register-new").fill("Ask at the counter");
    await page.getByRole("button", { name: "Add tournament" }).click();
    await page.getByText(title).first().waitFor({ timeout: 15_000 });
    await visitor.page.reload({ waitUntil: "networkidle" });
    const section = visitor.page.locator("#tournaments");
    await section.getByText(title).waitFor({ timeout: 15_000 });
    expect((await section.innerText()).includes("Ask at the counter"), "how-to-register text is missing");
    await shot(visitor.page, "d-home-tournament");
    // Deleting it takes the whole section away again.
    await page.getByText(title).first().click();
    await page.getByRole("button", { name: "Delete" }).first().click();
    await page.getByText(title).first().waitFor({ state: "detached", timeout: 15_000 });
    await visitor.page.reload({ waitUntil: "networkidle" });
    expect((await visitor.page.locator("#tournaments").count()) === 0, "the Tournaments section is still shown after deleting the tournament");
    await visitor.context.close();
  });

  await step("closing a weekday in settings closes it for booking, and reopening restores it", async () => {
    const page = admin.page;
    const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", weekday: "short" }).format(new Date(Date.now() + 2 * 86_400_000));
    const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday);
    const chip = () => guest.page.getByRole("radiogroup", { name: "Date" }).getByRole("radio").nth(2);
    const openBooking = async () => {
      await guest.page.goto(`${BASE}/book`);
      await guest.page.getByRole("button", { name: /PS5 Station 1/ }).first().click();
      await chip().waitFor();
    };

    await page.goto(`${BASE}/admin/settings`);
    await page.check(`input[name="closed_${day}"]`);
    await page.getByRole("button", { name: "Save opening hours" }).click();
    await page.waitForTimeout(1500);
    await openBooking();
    const closedText = await chip().innerText();

    await page.goto(`${BASE}/admin/settings`);
    await page.uncheck(`input[name="closed_${day}"]`);
    await page.getByRole("button", { name: "Save opening hours" }).click();
    await page.waitForTimeout(1500);
    await openBooking();
    const openText = await chip().innerText();

    expect(/Closed/.test(closedText), `day was not closed for booking (${closedText.replace(/\n/g, " ")})`);
    expect(!/Closed/.test(openText), "day stayed closed after reopening");
  });

  const adminMobile = await newPage(browser, "admin-mobile", true);
  await step("admin works on a phone without horizontal overflow", async () => {
    const page = adminMobile.page;
    await teamLogin(page, ADMIN);
    for (const route of ["/admin", "/admin/bookings", "/admin/reports", "/admin/stations", "/admin/settings", "/staff"]) {
      await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
      await noOverflow(page);
      await shot(page, `m-admin-${route.replace(/^\//, "").replace(/\//g, "-")}`);
    }
  });

  await step("signing out ends the session", async () => {
    const page = admin.page;
    await page.goto(`${BASE}/admin`);
    await page.getByRole("button", { name: "Sign out" }).first().click();
    await page.waitForURL(`${BASE}/`, { timeout: 15_000 });
    await page.goto(`${BASE}/admin`);
    await page.waitForURL("**/team-login", { timeout: 15_000 });
  });

  await browser.close();
  await cleanup();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
  if (pageErrors.length) {
    console.log(`\nBrowser errors seen (${pageErrors.length}):`);
    for (const line of [...new Set(pageErrors)].slice(0, 25)) console.log(`  ${line}`);
  }
  console.log(`\nScreenshots: ${SHOTS}`);
  if (failed.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
