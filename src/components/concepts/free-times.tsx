"use client";

import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { bookHref, useAvailability } from "./use-availability";

type Props = {
  station: { id: string; slug: string };
  date: string;
  duration: number;
  gameId?: string | null;
  limit?: number;
  /** Called instead of going straight to the booking page. */
  onPick?: (start: number, label: string) => void;
  selected?: number | null;
  className?: string;
  buttonClassName?: string;
  selectedClassName?: string;
  messageClassName?: string;
};

/** The really-free start times for one station, as buttons. Shared by the concepts; each styles it differently. */
export function FreeTimes(p: Props) {
  const router = useRouter();
  const { loading, failed, data } = useAvailability(p.station.id, p.date, p.duration);
  const free = data?.open ? data.slots.filter((s) => s.available) : [];
  const message = cn("text-sm text-muted-foreground", p.messageClassName);

  if (loading)
    return (
      <p className={cn(message, "flex items-center gap-2")}>
        <Loader2 className="size-4 animate-spin" aria-hidden /> Checking the schedule…
      </p>
    );
  if (failed) return <p className={message}>Could not load times. Try again.</p>;
  if (data && !data.open) return <p className={message}>{data.reason}</p>;
  if (free.length === 0) return <p className={message}>Fully booked for this length. Try another day or a shorter session.</p>;

  return (
    <div className={p.className}>
      {free.slice(0, p.limit ?? free.length).map((slot) => (
        <button
          key={slot.startMinutes}
          type="button"
          aria-pressed={p.onPick ? p.selected === slot.startMinutes : undefined}
          onClick={() =>
            p.onPick
              ? p.onPick(slot.startMinutes, slot.label)
              : router.push(bookHref({ slug: p.station.slug, date: p.date, duration: p.duration, start: slot.startMinutes, gameId: p.gameId }))
          }
          className={cn(p.buttonClassName, p.selected === slot.startMinutes && p.selectedClassName)}
        >
          {slot.label}
        </button>
      ))}
    </div>
  );
}

/** Small shared header so every concept links back to the gallery. */
export function firstOpen(dates: { date: string; closed: boolean }[]) {
  return dates.find((d) => !d.closed)?.date ?? dates[0].date;
}
