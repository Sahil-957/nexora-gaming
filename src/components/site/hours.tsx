"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { DAY_NAMES, localParts, minutesLabel } from "@/lib/time";

export type HoursRow = { dayOfWeek: number; isClosed: boolean; opensAt: number; closesAt: number };

type Now = { dayOfWeek: number; minutes: number };

/** The venue's local day and time, read in the browser so pages stay static. */
function useVenueNow(timezone: string) {
  const [now, setNow] = useState<Now | null>(null);
  useEffect(() => {
    const update = () => {
      const parts = localParts(new Date(), timezone);
      setNow({ dayOfWeek: parts.dayOfWeek, minutes: parts.minutes });
    };
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, [timezone]);
  return now;
}

function isOpen(hours: HoursRow[], now: Now) {
  const today = hours.find((h) => h.dayOfWeek === now.dayOfWeek);
  if (today && !today.isClosed && now.minutes >= today.opensAt && now.minutes < today.closesAt) return true;
  // Still open from yesterday when closing time runs past midnight.
  const yesterday = hours.find((h) => h.dayOfWeek === (now.dayOfWeek + 6) % 7);
  return Boolean(
    yesterday && !yesterday.isClosed && yesterday.closesAt > 1440 && now.minutes < yesterday.closesAt - 1440,
  );
}

/** Weekly opening hours, Monday first, with today's row highlighted. */
export function HoursTable({
  hours,
  timezone,
  className,
}: {
  hours: HoursRow[];
  timezone: string;
  className?: string;
}) {
  const now = useVenueNow(timezone);
  const order = [1, 2, 3, 4, 5, 6, 0];

  if (hours.length === 0) {
    return <p className="text-sm text-muted-foreground">Opening hours will be posted soon.</p>;
  }

  return (
    <table className={cn("w-full text-sm", className)}>
      <caption className="sr-only">Opening hours</caption>
      <tbody>
        {order.map((day) => {
          const row = hours.find((h) => h.dayOfWeek === day);
          if (!row) return null;
          const today = now?.dayOfWeek === day;
          return (
            <tr
              key={day}
              className={cn("border-b border-line last:border-0", today && "text-foreground")}
              aria-current={today ? "date" : undefined}
            >
              <th
                scope="row"
                className={cn("py-3 text-left font-normal", today ? "font-medium text-foreground" : "text-muted-foreground")}
              >
                <span className="inline-flex items-center gap-2">
                  {today && <span className="size-1.5 rounded-full bg-volt" aria-hidden />}
                  {DAY_NAMES[day]}
                  {today && <span className="sr-only">(today)</span>}
                </span>
              </th>
              <td className={cn("py-3 text-right tabular-nums", today ? "font-medium" : "text-foreground/80")}>
                {row.isClosed ? "Closed" : `${minutesLabel(row.opensAt)} – ${minutesLabel(row.closesAt)}`}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** "Open now" / "Closed now", worked out from the configured hours. Renders nothing until mounted. */
export function OpenNowBadge({
  hours,
  timezone,
  className,
}: {
  hours: HoursRow[];
  timezone: string;
  className?: string;
}) {
  const now = useVenueNow(timezone);
  if (!now || hours.length === 0) return null;
  const open = isOpen(hours, now);
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-2 rounded-full border px-3 text-xs font-medium",
        open ? "border-success/30 bg-success/10 text-success" : "border-line bg-white/5 text-muted-foreground",
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full bg-current", open && "animate-pulse-soft")} aria-hidden />
      {open ? "Open now" : "Closed now"}
    </span>
  );
}
