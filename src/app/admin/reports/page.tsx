import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, BarChart3, Download, Minus } from "lucide-react";
import { can, requirePermission } from "@/lib/auth/session";
import { displayPhone, formatMoney, titleCase } from "@/lib/format";
import { DAY_NAMES, formatDateStr } from "@/lib/time";
import { cn } from "@/lib/utils";
import { getSite } from "@/server/services/site";
import { getReport, MAX_RANGE_DAYS, RANGE_PRESETS, resolveRange, type ReportRange } from "@/server/services/reports";
import { PageHeader, Section } from "@/components/admin/page-header";
import { ColumnChart, HeatGrid, SERIES_COLOR } from "@/components/admin/report-charts";
import { EmptyState } from "@/components/shared/status";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Reports" };
export const instant = false;

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

const hoursText = (minutes: number) => {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${new Intl.NumberFormat("en-IN").format(hours)} h`;
};
const percent = (ratio: number | null) => (ratio === null ? "—" : `${Math.round(ratio * 1000) / 10}%`);
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const STATUS_LABELS: Record<string, string> = { IN_PROGRESS: "In session", CHECKED_IN: "Checked in", NO_SHOW: "No-show" };
const SOURCE_LABELS: Record<string, string> = { ONLINE: "Online", WALK_IN: "Walk-in", ADMIN: "Added by team" };
const BUCKET_WORDS = { day: "day", week: "week", month: "month" } as const;

export default async function AdminReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const user = await requirePermission("reports.view");
  const [query, site] = await Promise.all([searchParams, getSite()]);
  const tz = site.location.timezone;
  const currency = site.settings.currency;
  const range = resolveRange({ range: one(query.range), from: one(query.from), to: one(query.to) }, tz);
  const { report, previous } = await getReport(site, range);
  const s = report.summary;
  const p = previous.summary;
  const money = (amount: number) => formatMoney(amount, currency);
  const showCustomers = can(user, "customers.view");
  const exportHref = (type: string) => `/admin/reports/export?type=${type}&from=${range.from}&to=${range.to}`;
  const empty = s.bookings === 0 && s.paymentCount === 0;
  const per = BUCKET_WORDS[report.bucket];

  const tiles: TileProps[] = [
    {
      label: "Revenue collected",
      value: money(s.revenue),
      hint: `${plural(s.paymentCount, "payment")} received`,
      delta: change(s.revenue, p.revenue, true),
    },
    {
      label: "Bookings",
      value: String(s.kept),
      hint: `${s.completed} completed · excludes cancelled and no-shows`,
      delta: change(s.kept, p.kept, true),
    },
    {
      label: "Hours booked",
      value: hoursText(s.bookedMinutes),
      hint: "Station time across all kept bookings",
      delta: change(s.bookedMinutes, p.bookedMinutes, true),
    },
    {
      label: "Average booking value",
      value: s.averageValue === null ? "—" : money(s.averageValue),
      hint: s.unpriced > 0 ? `${plural(s.unpriced, "booking")} had no price set` : `${money(s.billed)} billed in total`,
      delta: s.averageValue !== null && p.averageValue !== null ? change(s.averageValue, p.averageValue, true) : undefined,
    },
    {
      label: "Customers",
      value: String(s.customers),
      hint: `${s.newCustomers} new · ${s.returningCustomers} returning`,
      delta: change(s.customers, p.customers, true),
    },
    {
      label: "Cancelled",
      value: percent(s.cancellationRate),
      hint: `${s.cancelled} cancelled · ${plural(s.noShow, "no-show")} (${percent(s.noShowRate)})`,
      delta:
        s.cancellationRate !== null && p.cancellationRate !== null
          ? points(s.cancellationRate, p.cancellationRate, false)
          : undefined,
    },
    {
      label: "Unpaid balance",
      value: money(s.outstanding),
      hint: s.outstandingCount ? `Across ${plural(s.outstandingCount, "completed session")}` : "Every completed session is paid",
    },
    {
      label: "Discounts given",
      value: money(s.discounts),
      hint: report.coupons.length ? `${plural(report.coupons.length, "coupon code")} used` : "No coupons used",
    },
  ];

  return (
    <>
      <PageHeader
        title="Reports"
        description="Revenue, bookings and station use for any period, calculated from recorded bookings and payments."
        actions={
          <>
            <a href={exportHref("bookings")} download className={buttonVariants({ variant: "outline", size: "lg" })}>
              <Download aria-hidden /> Bookings CSV
            </a>
            <a href={exportHref("payments")} download className={buttonVariants({ variant: "outline", size: "lg" })}>
              <Download aria-hidden /> Payments CSV
            </a>
          </>
        }
      />

      <RangeFilter range={range} />

      <p className="mb-5 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{rangeText(range)}</span>
        {" · "}
        {plural(range.days, "day")} · compared with {rangeText(previous.range)}
      </p>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((tile) => (
          <Tile key={tile.label} {...tile} />
        ))}
      </div>

      {empty ? (
        <EmptyState
          className="mt-6"
          icon={<BarChart3 />}
          title="Nothing recorded in this period"
          description="There are no bookings or payments between these dates. Choose a different period, or check back once sessions have been booked."
        />
      ) : (
        <>
          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <Section title="Revenue collected" description={`Payments received per ${per}, by the date they were paid.`}>
              <ColumnChart
                unit="money"
                currency={currency}
                points={report.series.map((d) => ({ key: d.key, label: d.label, longLabel: d.longLabel, value: d.revenue }))}
              />
              <DataTable
                caption={`Revenue per ${per}`}
                head={[titleCase(per), "Revenue"]}
                rows={report.series.map((d) => [d.longLabel, money(d.revenue)])}
              />
            </Section>
            <Section title="Bookings" description={`Sessions per ${per}, by start date. Cancelled and no-show bookings are left out.`}>
              <ColumnChart
                unit="count"
                noun={["booking", "bookings"]}
                points={report.series.map((d) => ({ key: d.key, label: d.label, longLabel: d.longLabel, value: d.bookings }))}
              />
              <DataTable
                caption={`Bookings per ${per}`}
                head={[titleCase(per), "Bookings", "Hours booked"]}
                rows={report.series.map((d) => [d.longLabel, String(d.bookings), hoursText(d.minutes)])}
              />
            </Section>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-3">
            <Section title="Payment methods" description="How customers paid.">
              {report.methods.length === 0 ? (
                <Quiet>No payments were recorded in this period.</Quiet>
              ) : (
                <BarList
                  items={report.methods.map((m) => ({
                    label: m.method === "UPI" ? "UPI" : titleCase(m.method),
                    value: m.amount,
                    display: money(m.amount),
                    note: plural(m.count, "payment"),
                  }))}
                />
              )}
            </Section>
            <Section title="Where bookings came from" description="Kept bookings by how they were made.">
              {report.sources.length === 0 ? (
                <Quiet>No bookings in this period.</Quiet>
              ) : (
                <BarList
                  items={report.sources.map((src) => ({
                    label: SOURCE_LABELS[src.source] ?? titleCase(src.source),
                    value: src.bookings,
                    display: String(src.bookings),
                    note: `${money(src.billed)} billed`,
                  }))}
                />
              )}
            </Section>
            <Section title="Booking outcomes" description="Every booking in the period by its current status.">
              {report.statuses.length === 0 ? (
                <Quiet>No bookings in this period.</Quiet>
              ) : (
                <BarList
                  items={report.statuses.map((row) => ({
                    label: STATUS_LABELS[row.status] ?? titleCase(row.status),
                    value: row.count,
                    display: String(row.count),
                    note: percent(row.count / s.bookings),
                  }))}
                />
              )}
            </Section>
          </div>

          <Section
            title="Stations"
            description="Time booked on each station, as a share of the hours the venue was open in this period."
            className="mt-6"
          >
            {report.stations.length === 0 ? (
              <Quiet>No stations have been added yet.</Quiet>
            ) : (
              <div className="-mx-2 overflow-x-auto">
                <table className="w-full min-w-[36rem] text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr className="border-b border-line">
                      <th className="px-2 py-2.5 font-medium">Station</th>
                      <th className="px-2 py-2.5 text-right font-medium">Bookings</th>
                      <th className="px-2 py-2.5 text-right font-medium">Hours booked</th>
                      <th className="w-[34%] px-2 py-2.5 font-medium">Share of open hours</th>
                      <th className="px-2 py-2.5 text-right font-medium">Billed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.stations.map((station) => (
                      <tr key={station.id} className="border-b border-line last:border-0">
                        <td className="px-2 py-3 font-medium">{station.name}</td>
                        <td className="px-2 py-3 text-right tabular-nums">{station.bookings}</td>
                        <td className="px-2 py-3 text-right tabular-nums">{hoursText(station.minutes)}</td>
                        <td className="px-2 py-3">
                          <div className="flex items-center gap-3">
                            <span className="block h-2 flex-1 overflow-hidden rounded-full bg-[#257de0]/15" aria-hidden>
                              <span
                                className="block h-full rounded-full"
                                style={{ width: `${Math.min(100, (station.utilisation ?? 0) * 100)}%`, background: SERIES_COLOR }}
                              />
                            </span>
                            <span className="w-12 text-right tabular-nums">{percent(station.utilisation)}</span>
                          </div>
                        </td>
                        <td className="px-2 py-3 text-right tabular-nums">{money(station.billed)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-4 text-xs text-muted-foreground">
              Open hours use the opening times currently saved in Settings ({hoursText(report.openMinutes)} per station in this
              period). Sessions outside those times can take a station above 100%.
            </p>
          </Section>

          <Section
            title="Busiest times"
            description="Station time booked in each hour of the week, added up over the period."
            className="mt-6"
          >
            {report.heat.max === 0 ? (
              <Quiet>No sessions in this period.</Quiet>
            ) : (
              <>
                <HeatGrid
                  hours={report.heat.hours}
                  max={report.heat.max}
                  days={WEEK_ORDER.map((day) => ({
                    name: DAY_NAMES[day],
                    short: DAY_NAMES[day].slice(0, 3),
                    values: report.heat.rows[day],
                  }))}
                />
                <DataTable
                  caption="Station-hours booked by weekday and hour"
                  head={["Day", ...report.heat.hours.map(hourLabel)]}
                  rows={WEEK_ORDER.map((day) => [
                    DAY_NAMES[day],
                    ...report.heat.rows[day].map((minutes) => (minutes ? String(Math.round((minutes / 60) * 10) / 10) : "0")),
                  ])}
                />
              </>
            )}
          </Section>

          <div className={cn("mt-6 grid gap-6", showCustomers ? "xl:grid-cols-3" : "xl:grid-cols-2")}>
            <Section title="Most played games" description="From bookings where a game was chosen.">
              {report.games.length === 0 ? (
                <Quiet>No bookings in this period named a game.</Quiet>
              ) : (
                <RankTable
                  head={["Game", "Bookings", "Hours"]}
                  rows={report.games.map((g) => ({ key: g.id, cells: [g.title, String(g.bookings), hoursText(g.minutes)] }))}
                />
              )}
            </Section>
            {showCustomers && (
              <Section title="Top customers" description="By the value of their kept bookings.">
                {report.customers.length === 0 ? (
                  <Quiet>No bookings in this period.</Quiet>
                ) : (
                  <RankTable
                    head={["Customer", "Bookings", "Billed"]}
                    rows={report.customers.map((c) => ({
                      key: c.phone || c.name,
                      cells: [
                        <Link
                          key="name"
                          href={`/admin/bookings?q=${encodeURIComponent(c.phone || c.name)}`}
                          className="underline-offset-4 hover:underline"
                        >
                          {c.name}
                          <span className="block text-xs text-muted-foreground">{c.phone ? displayPhone(c.phone) : "No phone number"}</span>
                        </Link>,
                        String(c.bookings),
                        money(c.billed),
                      ],
                    }))}
                  />
                )}
              </Section>
            )}
            <Section title="Coupons" description="Codes redeemed on kept bookings.">
              {report.coupons.length === 0 ? (
                <Quiet>No coupons were used in this period.</Quiet>
              ) : (
                <RankTable
                  head={["Code", "Uses", "Discount"]}
                  rows={report.coupons.map((c) => ({
                    key: c.code,
                    cells: [<span key="code" className="font-mono">{c.code}</span>, String(c.uses), money(c.discount)],
                  }))}
                />
              )}
            </Section>
          </div>
        </>
      )}

      <details className="mt-6 rounded-2xl border border-line px-5 py-4 text-sm">
        <summary className="cursor-pointer font-medium">How these numbers are calculated</summary>
        <ul className="mt-3 grid list-disc gap-1.5 pl-5 text-muted-foreground">
          <li>Revenue collected is money actually received: payments recorded as paid, counted on the day they were paid.</li>
          <li>A booking is counted in the period its session starts in, using the venue&apos;s local time.</li>
          <li>Bookings, hours, customers and billed amounts leave out cancelled bookings and no-shows.</li>
          <li>Billed is the price agreed on each booking after discounts. It can differ from revenue when a session is paid on another day or not yet paid.</li>
          <li>Unpaid balance is what is still owed on completed sessions that started in this period.</li>
          <li>A new customer is a phone number with no earlier kept booking. Walk-ins without a phone number are told apart by name and always count as new.</li>
          <li>Changes compare against the period of the same length immediately before.</li>
        </ul>
      </details>
    </>
  );
}

/** Monday first, the way a venue week is usually read. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const hourLabel = (hour: number) => `${hour % 12 === 0 ? 12 : hour % 12} ${hour % 24 < 12 ? "AM" : "PM"}`;
const rangeText = (range: ReportRange) =>
  range.from === range.to ? formatDateStr(range.from, true) : `${formatDateStr(range.from, true)} – ${formatDateStr(range.to, true)}`;

// ───────────────────── Period filter ─────────────────────

function RangeFilter({ range }: { range: ReportRange }) {
  return (
    <div className="panel mb-5 flex flex-col gap-4 p-4 lg:flex-row lg:items-end lg:justify-between">
      <nav className="flex flex-wrap gap-1.5" aria-label="Period">
        {RANGE_PRESETS.map((preset) => {
          const active = range.preset === preset.key;
          return (
            <Link
              key={preset.key}
              href={preset.key === "30d" ? "/admin/reports" : `/admin/reports?range=${preset.key}`}
              aria-current={active ? "true" : undefined}
              className={cn(
                "inline-flex h-9 items-center rounded-full border px-3.5 text-sm transition",
                active
                  ? "border-volt/40 bg-volt/20 font-medium text-foreground"
                  : "border-line text-muted-foreground hover:border-white/20 hover:text-foreground",
              )}
            >
              {preset.label}
            </Link>
          );
        })}
      </nav>
      <form action="/admin/reports" className="flex flex-wrap items-end gap-2">
        <div className="grid gap-1.5">
          <label htmlFor="from" className="text-xs text-muted-foreground">
            From
          </label>
          <input id="from" name="from" type="date" required defaultValue={range.from} className="field-input h-9 w-40" />
        </div>
        <div className="grid gap-1.5">
          <label htmlFor="to" className="text-xs text-muted-foreground">
            To
          </label>
          <input id="to" name="to" type="date" required defaultValue={range.to} className="field-input h-9 w-40" />
        </div>
        <button type="submit" className={buttonVariants({ variant: "outline", size: "lg", className: "h-9" })}>
          Apply
        </button>
        <p className="basis-full text-xs text-muted-foreground lg:text-right">Up to {MAX_RANGE_DAYS} days, ending today at the latest.</p>
      </form>
    </div>
  );
}

// ───────────────────── Stat tiles ─────────────────────

type Delta = { text: string; direction: "up" | "down" | "flat"; good: boolean | null };
type TileProps = { label: string; value: string; hint?: string; delta?: Delta };

/** Percentage change against the previous period. */
function change(current: number, previous: number, upIsGood: boolean): Delta | undefined {
  if (previous === 0) return current === 0 ? undefined : { text: "None in the previous period", direction: "up", good: null };
  const ratio = (current - previous) / previous;
  const rounded = Math.round(Math.abs(ratio) * 100);
  if (rounded === 0) return { text: "No change", direction: "flat", good: null };
  const up = ratio > 0;
  return { text: `${rounded}% ${up ? "more" : "less"} than before`, direction: up ? "up" : "down", good: up === upIsGood };
}

/** Change of a rate, in percentage points. */
function points(current: number, previous: number, upIsGood: boolean): Delta {
  const diff = Math.round((current - previous) * 1000) / 10;
  if (diff === 0) return { text: "No change", direction: "flat", good: null };
  return {
    text: `${Math.abs(diff)} points ${diff > 0 ? "higher" : "lower"} than before`,
    direction: diff > 0 ? "up" : "down",
    good: diff > 0 === upIsGood,
  };
}

function Tile({ label, value, hint, delta }: TileProps) {
  const Icon = delta?.direction === "up" ? ArrowUpRight : delta?.direction === "down" ? ArrowDownRight : Minus;
  return (
    <div className="panel p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-3 text-3xl font-semibold tracking-tight">{value}</p>
      {delta && (
        <p
          className={cn(
            "mt-2 flex items-center gap-1 text-xs",
            delta.good === true ? "text-success" : delta.good === false ? "text-destructive" : "text-muted-foreground",
          )}
        >
          <Icon className="size-3.5 shrink-0" aria-hidden />
          {delta.text}
        </p>
      )}
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

// ───────────────────── Small building blocks ─────────────────────

function Quiet({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

/** Ranked horizontal bars with the value printed at the end of each bar. */
function BarList({ items }: { items: { label: string; value: number; display: string; note?: string }[] }) {
  const max = Math.max(...items.map((item) => item.value), 0);
  return (
    <ul className="grid gap-3.5">
      {items.map((item) => (
        <li key={item.label} className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span>{item.label}</span>
            {item.note && <span className="text-xs text-muted-foreground">{item.note}</span>}
          </div>
          <div className="flex items-center gap-2.5">
            <span
              className="block h-3 rounded-r-[4px]"
              style={{ width: `calc((100% - 5.5rem) * ${max > 0 ? item.value / max : 0})`, minWidth: item.value > 0 ? 2 : 0, background: SERIES_COLOR }}
              aria-hidden
            />
            <span className="text-sm font-medium whitespace-nowrap tabular-nums">{item.display}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

function RankTable({ head, rows }: { head: string[]; rows: { key: string; cells: React.ReactNode[] }[] }) {
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-muted-foreground">
        <tr className="border-b border-line">
          {head.map((title, i) => (
            <th key={title} className={cn("py-2 font-medium", i > 0 && "pl-3 text-right")}>
              {title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className="border-b border-line last:border-0">
            {row.cells.map((cell, i) => (
              <td key={i} className={cn("py-2.5", i > 0 && "pl-3 text-right whitespace-nowrap tabular-nums")}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The numbers behind a chart, for screen readers and for anyone who prefers a table. */
function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <details className="mt-4 text-sm">
      <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">View as table</summary>
      <div className="mt-3 max-h-72 overflow-auto rounded-xl border border-line">
        <table className="w-full text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-popover text-left text-muted-foreground">
            <tr>
              {head.map((title, i) => (
                <th key={`${title}-${i}`} scope="col" className={cn("px-3 py-2 font-medium whitespace-nowrap", i > 0 && "text-right")}>
                  {title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className="border-t border-line">
                {row.map((cell, i) =>
                  i === 0 ? (
                    <th key={i} scope="row" className="px-3 py-2 text-left font-normal whitespace-nowrap">
                      {cell}
                    </th>
                  ) : (
                    <td key={i} className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
