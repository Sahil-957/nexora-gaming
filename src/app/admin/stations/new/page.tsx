import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { StationForm } from "../station-form";

export const metadata: Metadata = { title: "Add station" };
export const instant = false;

export default async function NewStationPage() {
  await requirePermission("stations.manage");
  const settings = await db.businessSettings.findFirst({ select: { currency: true } });

  return (
    <>
      <PageHeader
        title="Add station"
        description="After creating it you can list its hardware and choose which games it offers."
        back={{ href: "/admin/stations", label: "Stations" }}
      />
      <Section className="max-w-3xl">
        <StationForm currency={settings?.currency ?? "INR"} />
      </Section>
    </>
  );
}
