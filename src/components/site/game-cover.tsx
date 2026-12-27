import { cn } from "@/lib/utils";

/**
 * Cover for a game. Shows the uploaded image when there is one; otherwise it
 * draws typographic cover art whose colours are derived from the title, so
 * each game keeps the same look everywhere. No hooks: works in server and
 * client components. The caller sets the size (default aspect ratio 3:4).
 */
export function GameCover({
  title,
  genre,
  coverImageUrl,
  className,
}: {
  title: string;
  genre?: string | null;
  coverImageUrl?: string | null;
  className?: string;
}) {
  const base = cn("relative isolate aspect-[3/4] overflow-hidden rounded-2xl bg-surface-2", className);

  if (coverImageUrl) {
    return (
      <div className={base}>
        {/* eslint-disable-next-line @next/next/no-img-element -- admin uploads of unknown size, served from /public */}
        <img
          src={coverImageUrl}
          alt={`${title} cover`}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full object-cover"
        />
      </div>
    );
  }

  const seed = hash(title);
  // Any hue goes: a wall of covers should look like a shelf of bright game boxes.
  const hue = seed % 360;
  const hue2 = (hue + 40 + ((seed >> 7) % 50)) % 360;
  const angle = 115 + ((seed >> 3) % 90);
  const variant = seed % 3;
  const words = title.split(/\s+/).filter(Boolean);
  const initials = (words.length > 1 ? words.slice(0, 3).map((w) => w[0]) : [title.slice(0, 2)])
    .join("")
    .toUpperCase();

  return (
    <div
      className={base}
      role="img"
      aria-label={`${title} cover art`}
      style={{
        background: `linear-gradient(${angle}deg, oklch(0.7 0.19 ${hue}) 0%, oklch(0.55 0.2 ${hue2}) 60%, oklch(0.4 0.17 ${hue2}) 100%)`,
      }}
    >
      {/* light bloom */}
      <div
        aria-hidden
        className="absolute -top-1/4 -right-1/4 size-[85%] rounded-full blur-3xl"
        style={{ background: `oklch(0.85 0.16 ${hue} / 50%)` }}
      />
      {/* geometric motif, one of three */}
      <svg aria-hidden viewBox="0 0 120 160" preserveAspectRatio="none" className="absolute inset-0 size-full opacity-40">
        {variant === 0 &&
          Array.from({ length: 7 }, (_, i) => (
            <circle key={i} cx="96" cy="44" r={10 + i * 13} fill="none" stroke="white" strokeOpacity={0.5 - i * 0.06} strokeWidth="0.5" />
          ))}
        {variant === 1 &&
          Array.from({ length: 12 }, (_, i) => (
            <line key={i} x1={-20 + i * 16} y1="160" x2={30 + i * 16} y2="0" stroke="white" strokeOpacity="0.28" strokeWidth="0.5" />
          ))}
        {variant === 2 && (
          <>
            {Array.from({ length: 8 }, (_, i) => (
              <line key={`h${i}`} x1="0" y1={i * 22} x2="120" y2={i * 22} stroke="white" strokeOpacity="0.2" strokeWidth="0.5" />
            ))}
            {Array.from({ length: 6 }, (_, i) => (
              <line key={`v${i}`} x1={i * 24} y1="0" x2={i * 24} y2="160" stroke="white" strokeOpacity="0.2" strokeWidth="0.5" />
            ))}
          </>
        )}
      </svg>
      {/* oversized initials */}
      <span
        aria-hidden
        className="display absolute -right-[4%] -bottom-[9%] text-[5.5rem] leading-none text-paper/20 select-none sm:text-[6.5rem]"
      >
        {initials}
      </span>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
      <div aria-hidden className="absolute inset-0 flex flex-col justify-between p-4">
        <span className="pixel-label text-[0.6rem] text-paper/90">
          {genre || "Game"}
        </span>
        <span className="display line-clamp-3 text-lg leading-[1.05] text-paper sm:text-xl">{title}</span>
      </div>
      <div aria-hidden className="absolute inset-0 rounded-[inherit] ring-2 ring-white/15 ring-inset" />
    </div>
  );
}

function hash(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
