import { Gamepad2, Glasses, Joystick, Monitor, MonitorPlay, Users } from "lucide-react";
import { formatMoney } from "@/lib/format";
import type { StationDto } from "@/server/services/site";

const TYPE_LABELS: Record<string, string> = {
  CONSOLE: "PS5",
  PC: "PC",
  VR: "VR",
  SIMULATOR: "Racing sim",
  OTHER: "Station",
};

const TYPE_ICONS: Record<string, React.ElementType> = {
  CONSOLE: Gamepad2,
  PC: Monitor,
  VR: Glasses,
  SIMULATOR: Joystick,
  OTHER: MonitorPlay,
};

export function stationTypeLabel(type: string) {
  return TYPE_LABELS[type] ?? "Station";
}

export function StationIcon({ type, className }: { type: string; className?: string }) {
  const Icon = TYPE_ICONS[type] ?? MonitorPlay;
  return <Icon className={className} aria-hidden />;
}

export function playersLabel(capacity: number) {
  return capacity === 1 ? "1 player" : `Up to ${capacity} players`;
}

const STATION_TONES = ["bg-mint", "bg-coral", "bg-sky", "bg-volt-soft"];

/** One station as a facility card: what it is, who it fits, what it costs (if the owner has set a rate). */
export function StationCard({ station, currency, index }: { station: StationDto; currency: string; index: number }) {
  const maintenance = station.status === "MAINTENANCE";
  return (
    <article className="panel group relative flex h-full flex-col overflow-hidden p-6 transition-transform duration-200 hover:-translate-y-1 hover:-rotate-1">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 -right-24 size-56 rounded-full bg-volt/0 blur-3xl transition-colors duration-500 group-hover:bg-volt/20"
      />
      <div className="relative flex items-start justify-between gap-4">
        <span
          className={`grid size-12 place-items-center rounded-2xl border-2 border-drop text-drop shadow-[0_4px_0_0_var(--drop)] transition-transform group-hover:rotate-6 ${STATION_TONES[index % STATION_TONES.length]}`}
        >
          <StationIcon type={station.type} className="size-5" />
        </span>
        <span className="pixel-label text-muted-foreground">
          P{index + 1}
        </span>
      </div>

      <div className="relative mt-6 grid gap-2">
        <p className="pixel-label text-[0.62rem] text-volt">
          {[stationTypeLabel(station.type), ...station.platforms].join(" · ")}
        </p>
        <h3 className="text-2xl font-semibold">{station.name}</h3>
        {station.description && (
          <p className="line-clamp-3 text-sm text-muted-foreground">{station.description}</p>
        )}
      </div>

      <div className="relative mt-auto flex items-end justify-between gap-4 pt-8">
        <span className="inline-flex items-center gap-2 text-sm text-foreground/80">
          <Users className="size-4 text-muted-foreground" aria-hidden />
          {playersLabel(station.capacity)}
        </span>
        {maintenance ? (
          <span className="text-sm text-warning">Under maintenance</span>
        ) : station.hourlyRate !== null ? (
          <span className="text-right">
            <span className="display text-2xl">{formatMoney(station.hourlyRate, currency)}</span>
            <span className="text-sm text-muted-foreground"> / hour</span>
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">Price on request</span>
        )}
      </div>
    </article>
  );
}
