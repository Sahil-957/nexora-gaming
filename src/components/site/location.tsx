import { MapPin, MessageCircle, Navigation, Phone, Mail } from "lucide-react";
import { cn } from "@/lib/utils";
import { displayPhone } from "@/lib/format";
import type { Site } from "@/server/services/site";
import { InstagramIcon, instagramHandle } from "./brand";
import { addressLines } from "./site-footer";

/** Search text for the keyless Google Maps embed. */
function mapQuery(site: Site) {
  const { location, settings } = site;
  if (location.latitude !== null && location.longitude !== null) {
    return `${location.latitude},${location.longitude}`;
  }
  return [settings.businessName, location.addressLine, location.area, location.city, location.state]
    .filter(Boolean)
    .join(", ");
}

/** Embedded Google map of the venue (no API key needed). Greyscaled to sit in the dark theme. */
export function MapEmbed({ site, className }: { site: Site; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-line bg-surface", className)}>
      <iframe
        title={`Map showing ${site.settings.businessName}`}
        src={`https://www.google.com/maps?q=${encodeURIComponent(mapQuery(site))}&z=15&output=embed`}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        className="absolute inset-0 size-full border-0 [filter:grayscale(1)_invert(0.92)_contrast(0.9)_hue-rotate(180deg)]"
      />
    </div>
  );
}

export function Address({ site, className }: { site: Site; className?: string }) {
  const lines = addressLines(site.location);
  if (lines.length === 0) return null;
  return (
    <address className={cn("flex items-start gap-3 not-italic", className)}>
      <MapPin className="mt-0.5 size-4 shrink-0 text-volt" aria-hidden />
      <span>
        {lines.map((line) => (
          <span key={line} className="block">
            {line}
          </span>
        ))}
      </span>
    </address>
  );
}

/**
 * Every way to reach the venue that the owner has actually configured.
 * Anything left blank in Admin → Settings is simply not shown.
 */
export function ContactLinks({ site, className }: { site: Site; className?: string }) {
  const { settings } = site;
  const whatsappDigits = settings.whatsapp?.replace(/\D/g, "");
  const handle = instagramHandle(settings.instagramUrl);

  const links = [
    settings.googleMapsUrl && {
      href: settings.googleMapsUrl,
      label: "Get directions",
      detail: "Open in Google Maps",
      icon: <Navigation className="size-4" aria-hidden />,
      external: true,
    },
    settings.phone && {
      href: `tel:${settings.phone}`,
      label: "Call us",
      detail: displayPhone(settings.phone),
      icon: <Phone className="size-4" aria-hidden />,
      external: false,
    },
    whatsappDigits && {
      href: `https://wa.me/${whatsappDigits}`,
      label: "WhatsApp",
      detail: displayPhone(settings.whatsapp),
      icon: <MessageCircle className="size-4" aria-hidden />,
      external: true,
    },
    settings.instagramUrl && {
      href: settings.instagramUrl,
      label: "Instagram",
      detail: handle ?? "Follow us",
      icon: <InstagramIcon />,
      external: true,
    },
    settings.email && {
      href: `mailto:${settings.email}`,
      label: "Email",
      detail: settings.email,
      icon: <Mail className="size-4" aria-hidden />,
      external: false,
    },
  ].filter((link): link is Exclude<typeof link, null | undefined | "" | false> => Boolean(link));

  if (links.length === 0) return null;

  return (
    <ul className={cn("grid gap-2.5 sm:grid-cols-2", className)}>
      {links.map((link) => (
        <li key={link.label}>
          <a
            href={link.href}
            {...(link.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="flex items-center gap-3 rounded-xl border border-line bg-white/[0.02] px-4 py-3 transition-colors outline-none hover:border-white/20 hover:bg-white/[0.05] focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-volt/15 text-volt">
              {link.icon}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium">{link.label}</span>
              <span className="block truncate text-xs text-muted-foreground">{link.detail}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
