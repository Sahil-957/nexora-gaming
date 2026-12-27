import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * The venue's own logo, taken from its Instagram profile picture
 * (public/brand/nexora-logo.jpg, 150 px). Replace that file with a
 * higher-resolution original to sharpen it everywhere.
 */
export const LOGO_SRC = "/brand/nexora-logo.jpg";

export function LogoMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static brand asset
    <img
      src={LOGO_SRC}
      alt=""
      width={150}
      height={150}
      className={cn("size-10 rounded-full border-2 border-volt-soft/60 object-cover", className)}
    />
  );
}

export function Wordmark({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      aria-label="Nexora Gaming — home"
      className={cn(
        "inline-flex items-center gap-2.5 rounded-lg font-heading text-xl font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <LogoMark />
      <span>
        Nexora
        <span className="pixel-label ml-2 text-[0.6rem] text-volt">
          Gaming
        </span>
      </span>
    </Link>
  );
}

/** Instagram glyph (lucide no longer ships brand icons). */
export function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-4", className)}
      aria-hidden
    >
      <rect x="2" y="2" width="20" height="20" rx="5.5" />
      <circle cx="12" cy="12" r="4.2" />
      <path d="M17.6 6.4h.01" />
    </svg>
  );
}

/** "@handle" from an Instagram profile URL, or null. */
export function instagramHandle(url: string | null | undefined) {
  if (!url) return null;
  const match = /instagram\.com\/([^/?#]+)/i.exec(url);
  return match ? `@${match[1]}` : null;
}
