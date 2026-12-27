import type { Metadata } from "next";
import Link from "next/link";
import { MonitorPlay, Plus, Wrench } from "lucide-react";
import { PageHeader, Section } from "@/components/admin/page-header";
import { TableScroll, td, th } from "@/components/admin/controls";
import { EmptyState, Pill, StatusPill } from "@/components/shared/status";
import { buttonVariants } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatMoney, titleCase } from "@/lib/format";

export const metadata: Metadata = { title: "Stations" };
export const instant = false;

export default async function StationsPage() {
  await requirePermission("stations.manage");

  const [stations, settings] = await Promise.all([
    db.gamingStation.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        consoles: { select: { platform: true } },
        _count: { select: { games: true, maintenance: { where: { status: { not: "RESOLVED" } } } } },
      },
    }),
    db.businessSettings.findFirst({ select: { currency: true } }),
  ]);
  const currency = settings?.currency ?? "INR";
  const unpriced = stations.filter((s) => s.hourlyRate === null && s.status !== "DISABLED").length;

  return (
    <>
      <PageHeader
        title="Stations"
        description="Every bookable seat in the lounge: its hardware, capacity, price and status."
        actions={
          <Link href="/admin/stations/new" className={buttonVariants({ size: "lg" })}>
            <Plus aria-hidden /> Add station
          </Link>
        }
      />

      {unpriced > 0 && (
        <p className="mb-6 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
          {unpriced} station{unpriced === 1 ? " has" : "s have"} no hourly rate yet. Customers can still book{" "}
          {unpriced === 1 ? "it" : "them"}, but they see “price confirmed at the venue”.
        </p>
      )}

      {stations.length === 0 ? (
        <EmptyState
          icon={<MonitorPlay />}
          title="No stations yet"
          description="Add your first gaming station to open it for bookings. Until then the booking page tells customers that stations are being set up."
          action={
            <Link href="/admin/stations/new" className={buttonVariants({ size: "lg" })}>
              <Plus aria-hidden /> Add station
            </Link>
          }
        />
      ) : (
        <Section>
          <TableScroll>
            <table className="w-full min-w-[720px] border-collapse">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>Station</th>
                  <th className={th}>Hardware</th>
                  <th className={th}>Players</th>
                  <th className={th}>Hourly rate</th>
                  <th className={th}>Status</th>
                  <th className={th}>Online</th>
                  <th className={th}>Issues</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {stations.map((s) => {
                  const platforms = [...new Set(s.consoles.map((c) => c.platform))];
                  return (
                    <tr key={s.id} className="transition-colors hover:bg-white/[0.02]">
                      <td className={td}>
                        <Link href={`/admin/stations/${s.id}`} className="font-medium underline-offset-4 hover:underline">
                          {s.name}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {titleCase(s.type)} · {s._count.games} game{s._count.games === 1 ? "" : "s"}
                        </p>
                      </td>
                      <td className={`${td} text-muted-foreground`}>{platforms.length ? platforms.join(", ") : "—"}</td>
                      <td className={td}>
                        Up to {s.capacity}
                        <span className="text-xs text-muted-foreground"> ({s.includedPlayers} incl.)</span>
                      </td>
                      <td className={td}>
                        {s.hourlyRate === null ? (
                          <span className="text-warning">Not set</span>
                        ) : (
                          <>
                            {formatMoney(Number(s.hourlyRate), currency)}
                            {s.extraPlayerRate !== null && (
                              <span className="text-xs text-muted-foreground">
                                {" "}
                                +{formatMoney(Number(s.extraPlayerRate), currency)}/extra
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td className={td}>
                        <StatusPill status={s.status} />
                      </td>
                      <td className={td}>
                        {s.isBookableOnline ? <Pill tone="success">Bookable</Pill> : <Pill>Staff only</Pill>}
                      </td>
                      <td className={td}>
                        {s._count.maintenance > 0 ? (
                          <Pill tone="warning">
                            <Wrench className="size-3" aria-hidden />
                            {s._count.maintenance} open
                          </Pill>
                        ) : (
                          <span className="text-muted-foreground">None</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        </Section>
      )}
    </>
  );
}
