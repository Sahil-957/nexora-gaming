import { NextResponse, type NextRequest } from "next/server";
import { isDateStr } from "@/lib/time";
import { getSite } from "@/server/services/site";
import { durationOptions, getDayAvailability } from "@/server/services/availability";

/**
 * Live availability for one station on one day.
 * GET /api/availability?stationId=…&date=YYYY-MM-DD&duration=60
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const stationId = params.get("stationId") ?? "";
  const date = params.get("date") ?? "";
  const duration = Number(params.get("duration"));

  if (!stationId || !isDateStr(date) || !Number.isInteger(duration)) {
    return NextResponse.json({ error: "stationId, date and duration are required." }, { status: 400 });
  }

  const site = await getSite();
  if (!durationOptions(site).includes(duration)) {
    return NextResponse.json({ error: "Unsupported duration." }, { status: 400 });
  }

  const availability = await getDayAvailability(site, stationId, date, duration);
  return NextResponse.json(availability, { headers: { "Cache-Control": "no-store" } });
}
