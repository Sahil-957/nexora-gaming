import { NextResponse } from "next/server";
import { getSite } from "@/server/services/site";
import { getBookingByReference } from "@/server/services/booking-queries";

const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const escapeText = (value: string) => value.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");

/** Calendar file (.ics) for a booking, so customers can add it to their phone. */
export async function GET(_request: Request, { params }: RouteContext<"/api/bookings/[reference]/calendar">) {
  const { reference } = await params;
  if (!/^NX-[0-9A-Z]{6}$/.test(reference)) return new NextResponse("Not found", { status: 404 });

  const [booking, site] = await Promise.all([getBookingByReference(reference), getSite()]);
  if (!booking || booking.status === "CANCELLED" || booking.status === "NO_SHOW") {
    return new NextResponse("Not found", { status: 404 });
  }

  const { location, settings } = site;
  const address = [settings.businessName, location.addressLine, location.area, location.city, location.state]
    .filter(Boolean)
    .join(", ");

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Nexora Gaming//Booking//EN",
    "BEGIN:VEVENT",
    `UID:${booking.reference}@nexora-gaming`,
    `DTSTAMP:${stamp(booking.createdAt)}`,
    `DTSTART:${stamp(booking.startAt)}`,
    `DTEND:${stamp(booking.endAt)}`,
    `SUMMARY:${escapeText(`${settings.businessName} — ${booking.station.name}`)}`,
    `DESCRIPTION:${escapeText(`Booking reference ${booking.reference}. Players: ${booking.players}.`)}`,
    `LOCATION:${escapeText(address)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${booking.reference}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
