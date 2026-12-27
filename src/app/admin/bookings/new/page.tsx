import type { Metadata } from "next";
import Link from "next/link";
import { MonitorPlay } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { todayStr } from "@/lib/time";
import { getGames, getSite } from "@/server/services/site";
import { getStationBoard } from "@/server/services/dashboard";
import { PageHeader, Section } from "@/components/admin/page-header";
import { EmptyState } from "@/components/shared/status";
import { WalkInForm } from "@/components/admin/booking-controls";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Walk-in booking" };
export const instant = false;

export default async function NewWalkInPage() {
  await requirePermission("walkins.create");
  const [site, board, games] = await Promise.all([getSite(), getStationBoard(), getGames()]);

  return (
    <>
      <PageHeader
        title="Walk-in booking"
        description="Register a customer at the counter. Starting now checks them in and starts the session in one step."
        back={{ href: "/admin/bookings", label: "Bookings" }}
      />
      {board.length === 0 ? (
        <EmptyState
          icon={<MonitorPlay />}
          title="No stations yet"
          description="Add a station before taking bookings."
          action={
            <Link href="/admin/stations" className={buttonVariants({ variant: "outline", size: "lg" })}>
              Add a station
            </Link>
          }
        />
      ) : (
        <Section className="max-w-3xl">
          <WalkInForm
            stations={board.map((s) => ({ id: s.id, name: s.name, capacity: s.capacity, occupied: Boolean(s.session), status: s.status }))}
            games={games.map((g) => ({ id: g.id, title: g.title }))}
            returnTo="admin"
            today={todayStr(site.location.timezone)}
          />
        </Section>
      )}
    </>
  );
}
