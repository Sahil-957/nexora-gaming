import { cn } from "@/lib/utils";

/** A generic two-grip gamepad. Drawn, not a product photo or a trademarked shape. */
export function Pad({ className, x, y, scale }: { className?: string; x?: number; y?: number; scale?: number }) {
  const inner = (
    <>
      <path
        d="M30 14h60c14 0 22 10 25 26 3 16 3 34-8 36-8 1-13-8-19-18H32c-6 10-11 19-19 18C2 74 2 56 5 40 8 24 16 14 30 14Z"
        fill="var(--paper)"
        stroke="var(--drop)"
        strokeOpacity=".28"
        strokeWidth="1.5"
      />
      <rect x="44" y="18" width="32" height="16" rx="4" fill="var(--surface-2)" />
      <rect x="48" y="36" width="24" height="2" rx="1" fill="var(--volt)" />
      <circle cx="44" cy="48" r="7" fill="var(--drop)" />
      <circle cx="76" cy="48" r="7" fill="var(--drop)" />
      <path d="M23 26h6v-6h4v6h6v4h-6v6h-4v-6h-6Z" fill="var(--drop)" fillOpacity=".75" />
      <g fill="none" stroke="var(--drop)" strokeOpacity=".75" strokeWidth="1.6">
        <circle cx="92" cy="21" r="3.2" />
        <circle cx="92" cy="35" r="3.2" />
        <circle cx="85" cy="28" r="3.2" />
        <circle cx="99" cy="28" r="3.2" />
      </g>
    </>
  );
  if (x !== undefined) return <g transform={`translate(${x} ${y ?? 0}) scale(${scale ?? 1})`}>{inner}</g>;
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden>
      {inner}
    </svg>
  );
}

/** One couch setup, seen from the front: screen, sofa, and a pad on each taken seat. */
function CouchUnit({ players, seats }: { players: number; seats: number }) {
  const shown = Math.max(2, Math.min(seats, 4));
  const width = 160 / shown;
  return (
    <svg viewBox="0 0 240 200" className="h-auto w-full" aria-hidden>
      <defs>
        <linearGradient id="scene-glow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--volt)" />
          <stop offset="1" stopColor="var(--tk-hi)" />
        </linearGradient>
      </defs>
      {/* screen */}
      <rect x="28" y="6" width="184" height="84" rx="7" fill="var(--drop)" />
      <rect x="34" y="12" width="172" height="72" rx="3" fill="url(#scene-glow)" />
      <path d="M34 60 90 30l40 26 34-18 42 30v16H34Z" fill="var(--drop)" fillOpacity=".28" />
      <rect x="112" y="90" width="16" height="7" fill="var(--drop)" />
      <rect x="84" y="97" width="72" height="4" rx="2" fill="var(--drop)" />
      {/* sofa */}
      <rect x="26" y="122" width="188" height="46" rx="16" fill="var(--surface-2)" stroke="var(--drop)" strokeOpacity=".2" />
      <rect x="10" y="138" width="30" height="52" rx="12" fill="var(--paper)" stroke="var(--drop)" strokeOpacity=".25" />
      <rect x="200" y="138" width="30" height="52" rx="12" fill="var(--paper)" stroke="var(--drop)" strokeOpacity=".25" />
      {Array.from({ length: shown }, (_, i) => {
        const taken = i < players;
        const x = 40 + i * width;
        return (
          <g key={i}>
            <rect
              x={x + 2}
              y="150"
              width={width - 4}
              height="36"
              rx="9"
              fill={taken ? "var(--drop)" : "var(--paper)"}
              stroke="var(--drop)"
              strokeOpacity=".25"
              className="transition-[fill] duration-500"
            />
            {taken && <Pad x={x + width / 2 - 15} y={158} scale={0.25} />}
          </g>
        );
      })}
    </svg>
  );
}

/** The racing rig, side on: bucket seat, wheel, pedals and screen on one frame. */
function RacingUnit() {
  return (
    <svg viewBox="0 0 320 200" className="h-auto w-full" aria-hidden>
      <g stroke="var(--volt)" strokeWidth="3" strokeLinecap="round" opacity=".55">
        <path d="M6 70h44M18 96h30M2 122h40" />
      </g>
      {/* frame */}
      <rect x="44" y="170" width="250" height="9" rx="4.5" fill="var(--drop)" />
      <path d="M96 170v-14M150 170v-14M252 170l-12-70M286 170V48" stroke="var(--drop)" strokeWidth="6" strokeLinecap="round" />
      {/* bucket seat */}
      <path d="M82 52c-11 4-12 13-10 23l14 70c2 9 7 13 16 13h58c9 0 13-4 13-10s-4-10-13-10h-44l-12-68c-3-14-10-22-22-18Z" fill="var(--drop)" />
      <path d="M86 66 98 136" stroke="var(--tk-hi)" strokeWidth="3" strokeLinecap="round" />
      {/* wheel */}
      <rect x="222" y="84" width="34" height="20" rx="5" fill="var(--drop)" />
      <ellipse cx="214" cy="94" rx="9" ry="31" fill="none" stroke="var(--drop)" strokeWidth="7" />
      <path d="M214 63v8" stroke="var(--volt)" strokeWidth="7" strokeLinecap="round" />
      {/* pedals */}
      <path d="m262 150 10-18M276 152l10-18" stroke="var(--drop)" strokeWidth="6" strokeLinecap="round" />
      {/* screen */}
      <rect x="282" y="34" width="11" height="96" rx="4" fill="var(--drop)" />
      <rect x="277" y="40" width="5" height="84" rx="2" fill="var(--volt)" />
    </svg>
  );
}

export type SceneProps = {
  kind: "couch" | "racing";
  /** Players on each setup, one entry per setup. */
  split: number[];
  seats: number;
  photo?: string | null;
  className?: string;
};

/**
 * The picture beside the hero options. It follows the choice: one setup or
 * several, with a pad on every taken seat. If the venue has supplied its own
 * photo for the option, that is shown instead.
 */
export function SetupScene({ kind, split, seats, photo, className }: SceneProps) {
  const total = split.reduce((a, b) => a + b, 0);
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-line bg-paper", className)}>
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(60%_55%_at_50%_40%,color-mix(in_oklch,var(--volt)_14%,transparent),transparent)]" />
      <div key={`${kind}-${split.join("-")}`} className="relative flex h-full flex-col justify-center gap-6 p-6 animate-in fade-in zoom-in-95 duration-500 sm:p-10">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="mx-auto max-h-[22rem] w-full rounded-xl object-cover" />
        ) : kind === "racing" ? (
          <div className="mx-auto w-full max-w-lg">
            <RacingUnit />
          </div>
        ) : (
          <div className="flex items-end justify-center gap-4">
            {split.map((players, i) => (
              <div key={i} className={cn("min-w-0 flex-1", split.length === 1 ? "max-w-md" : "max-w-sm")}>
                <CouchUnit players={players} seats={seats} />
                {split.length > 1 && (
                  <p className="mt-2 text-center font-mono text-[0.65rem] tracking-[0.2em] text-muted-foreground uppercase">
                    Setup {i + 1} · {players}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
        {/* one pad per player; on the rig, one driver tag each */}
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          {kind === "racing" &&
            Array.from({ length: total }, (_, i) => (
              <span key={i} className="rounded-full border border-line bg-paper px-3 py-1 font-mono text-[0.65rem] tracking-[0.2em] uppercase animate-in fade-in slide-in-from-bottom-3 duration-500">
                Driver {i + 1}
              </span>
            ))}
          {kind !== "racing" && Array.from({ length: total }, (_, i) => (
            <Pad
              key={i}
              className={cn("animate-in fade-in slide-in-from-bottom-3 fill-mode-both duration-500", total > 6 ? "w-10" : total > 2 ? "w-14" : "w-20")}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
