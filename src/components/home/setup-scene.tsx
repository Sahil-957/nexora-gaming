import { cn } from "@/lib/utils";

/** Real product photos of the controller, cut out of their backdrops (see public/media/CREDITS.md). */
const PADS = ["/media/pad-white.png", "/media/pad-black.png"];

/**
 * The controllers for the group, one real pad per player, grouped by setup.
 * It follows the hero choice: one pad for solo, two for doubles, and for a
 * squad a cluster per setup.
 */
export function PadStage({ split, className }: { split: number[]; className?: string }) {
  const total = split.reduce((a, b) => a + b, 0);
  const size = total === 1 ? "w-64 sm:w-80" : total === 2 ? "w-40 sm:w-56" : total <= 4 ? "w-24 sm:w-32" : "w-16 sm:w-24";
  let n = 0;
  return (
    <div key={split.join("-")} className={cn("flex flex-wrap items-end justify-center gap-x-10 gap-y-8", className)}>
      {split.map((players, s) => (
        <div key={s} className="flex flex-col items-center gap-3">
          <div className="flex items-center justify-center -space-x-3 sm:-space-x-4">
            {Array.from({ length: players }, (_, i) => {
              const index = n++;
              return (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={i}
                  src={PADS[index % PADS.length]}
                  alt=""
                  style={{ animationDelay: `${index * 70}ms`, rotate: `${(i - (players - 1) / 2) * 7}deg` }}
                  className={cn(size, "h-auto fill-mode-both drop-shadow-[0_18px_22px_rgb(0_0_0/0.65)] animate-in fade-in slide-in-from-bottom-6 zoom-in-90 duration-500")}
                />
              );
            })}
          </div>
          {split.length > 1 && (
            <p className="border-l-2 border-volt bg-black/50 px-2.5 py-1 font-mono text-[0.65rem] tracking-[0.22em] uppercase backdrop-blur">
              Setup {s + 1} · {players} players
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
