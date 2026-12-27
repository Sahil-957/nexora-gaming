"use client";

import { useState } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Charts for the reports page. Colours are data colours, deliberately separate
 * from the violet used for buttons and links: one blue for single-series
 * charts, and one blue ramp (light = little, dark = a lot) for the heatmap.
 * Every chart on the page also has a table of the same numbers beside it.
 */
export const SERIES_COLOR = "#257de0";
export const HEAT_RAMP = ["#84b9f3", "#519ced", "#257de0", "#1757ac", "#0e3d7e"];

type Unit = "money" | "count";

function niceScale(max: number, unit: Unit) {
  if (max <= 0) return { top: unit === "count" ? 4 : 100, step: unit === "count" ? 1 : 25 };
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  let step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power;
  if (unit === "count") step = Math.max(1, Math.ceil(step));
  return { top: Math.ceil(max / step) * step, step };
}

function tickLabel(value: number, unit: Unit, compact: boolean) {
  if (compact) {
    return new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 }).format(value);
  }
  return unit === "count" ? String(value) : new Intl.NumberFormat("en-IN").format(value);
}

function Tooltip({ x, bottom, title, value }: { x: number; bottom: string; title: string; value: string }) {
  return (
    <div
      role="status"
      className={cn(
        "pointer-events-none absolute z-10 mb-2 rounded-lg border-2 border-drop/20 bg-popover px-3 py-2 text-xs whitespace-nowrap shadow-lg shadow-black/15",
        x < 0.25 ? "" : x > 0.75 ? "-translate-x-full" : "-translate-x-1/2",
      )}
      style={{ left: `${x * 100}%`, bottom }}
    >
      <p className="text-muted-foreground">{title}</p>
      <p className="mt-0.5 text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}

export type ColumnPoint = { key: string; label: string; longLabel: string; value: number };

/** One measure over time. Columns grow from a single zero baseline. */
export function ColumnChart({
  points,
  unit,
  currency = "INR",
  noun,
}: {
  points: ColumnPoint[];
  unit: Unit;
  currency?: string;
  /** For counts: ["booking", "bookings"]. */
  noun?: [string, string];
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...points.map((p) => p.value));
  const { top, step } = niceScale(max, unit);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const compact = top >= 10_000;
  const n = points.length;
  const labelEvery = Math.max(1, Math.ceil(n / 6));

  const display = (value: number) =>
    unit === "money" ? formatMoney(value, currency) : `${value} ${noun ? (value === 1 ? noun[0] : noun[1]) : ""}`.trim();
  const current = active === null ? null : points[active];

  return (
    <div className="flex gap-2">
      <div className="relative h-44 w-9 shrink-0 text-[0.6875rem] text-muted-foreground tabular-nums" aria-hidden>
        {ticks.map((tick) => (
          <span key={tick} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(tick / top) * 100}%` }}>
            {tickLabel(tick, unit, compact)}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative h-44">
          {ticks.map((tick) => (
            <span
              key={tick}
              className={cn("absolute inset-x-0 h-px", tick === 0 ? "bg-white/25" : "bg-white/[0.07]")}
              style={{ bottom: `${(tick / top) * 100}%` }}
              aria-hidden
            />
          ))}
          <div className="absolute inset-0 flex items-end" onMouseLeave={() => setActive(null)}>
            {points.map((point, i) => (
              <div
                key={point.key}
                role="img"
                tabIndex={0}
                aria-label={`${point.longLabel}: ${display(point.value)}`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(i)}
                className={cn(
                  "flex h-full min-w-0 flex-1 items-end justify-center px-px outline-none focus-visible:bg-white/[0.06]",
                  active === i && "bg-white/[0.04]",
                )}
              >
                <span
                  className="block w-full max-w-6 rounded-t-[4px] transition-opacity"
                  style={{
                    height: point.value > 0 ? `max(2px, ${(point.value / top) * 100}%)` : 0,
                    background: SERIES_COLOR,
                    opacity: active === null || active === i ? 1 : 0.55,
                  }}
                />
              </div>
            ))}
          </div>
          {current && active !== null && (
            <Tooltip
              x={(active + 0.5) / n}
              bottom={`${(current.value / top) * 100}%`}
              title={current.longLabel}
              value={display(current.value)}
            />
          )}
        </div>
        <div className="relative mt-2 h-4 text-[0.6875rem] text-muted-foreground" aria-hidden>
          {points.map((point, i) =>
            i % labelEvery === 0 ? (
              <span
                key={point.key}
                className="absolute top-0 -translate-x-1/2 leading-none whitespace-nowrap"
                style={{ left: `${((i + 0.5) / n) * 100}%` }}
              >
                {point.label}
              </span>
            ) : null,
          )}
        </div>
      </div>
    </div>
  );
}

const hourLabel = (hour: number) => `${hour % 12 === 0 ? 12 : hour % 12} ${hour % 24 < 12 ? "AM" : "PM"}`;
const stationHours = (minutes: number) => {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${hours} station-hour${hours === 1 ? "" : "s"} booked`;
};

/** Weekday × hour grid: how much station time was booked in each hour of the week. */
export function HeatGrid({
  days,
  hours,
  max,
}: {
  /** Rows in display order. */
  days: { name: string; short: string; values: number[] }[];
  hours: number[];
  max: number;
}) {
  const [active, setActive] = useState<{ row: number; col: number } | null>(null);
  const labelEvery = hours.length > 10 ? 3 : 2;
  const colour = (minutes: number) =>
    minutes <= 0 || max <= 0 ? undefined : HEAT_RAMP[Math.min(HEAT_RAMP.length - 1, Math.floor((minutes / max) * HEAT_RAMP.length))];
  const current = active ? days[active.row] : null;

  return (
    <div>
      <div className="flex gap-2">
        <div className="grid shrink-0 gap-0.5 pt-5 text-[0.6875rem] text-muted-foreground" aria-hidden>
          {days.map((day) => (
            <span key={day.name} className="flex h-6 items-center">
              {day.short}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-5 text-[0.6875rem] text-muted-foreground" aria-hidden>
            {hours.map((hour, i) =>
              i % labelEvery === 0 ? (
                <span key={hour} className="absolute top-0 leading-none whitespace-nowrap" style={{ left: `${(i / hours.length) * 100}%` }}>
                  {hourLabel(hour)}
                </span>
              ) : null,
            )}
          </div>
          <div
            className="relative grid gap-0.5"
            role="img"
            aria-label="Station time booked by weekday and hour. The same numbers are in the table below."
            onMouseLeave={() => setActive(null)}
          >
            {days.map((day, row) => (
              <div key={day.name} className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(0, 1fr))` }}>
                {day.values.map((minutes, col) => (
                  <span
                    key={col}
                    onMouseEnter={() => setActive({ row, col })}
                    onClick={() => setActive({ row, col })}
                    className={cn(
                      "block h-6 rounded-[3px]",
                      minutes <= 0 && "bg-white/[0.04]",
                      active?.row === row && active.col === col && "ring-1 ring-white/70",
                    )}
                    style={{ background: colour(minutes) }}
                  />
                ))}
              </div>
            ))}
            {active && current && (
              <Tooltip
                x={(active.col + 0.5) / hours.length}
                bottom={`${(days.length - active.row) * 26}px`}
                title={`${current.name}, ${hourLabel(hours[active.col])} – ${hourLabel(hours[active.col] + 1)}`}
                value={current.values[active.col] > 0 ? stationHours(current.values[active.col]) : "Nothing booked"}
              />
            )}
          </div>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-end gap-2 text-[0.6875rem] text-muted-foreground">
        <span>Less</span>
        <span className="flex gap-0.5" aria-hidden>
          <span className="block h-3 w-5 rounded-[3px] bg-white/[0.04]" />
          {HEAT_RAMP.map((hex) => (
            <span key={hex} className="block h-3 w-5 rounded-[3px]" style={{ background: hex }} />
          ))}
        </span>
        <span>More{max > 0 ? ` (up to ${Math.round((max / 60) * 10) / 10} station-hours)` : ""}</span>
      </div>
    </div>
  );
}
