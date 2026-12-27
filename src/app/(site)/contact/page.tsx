import type { Metadata } from "next";
import { ContactForm } from "@/components/site/contact-form";
import { HoursTable, OpenNowBadge } from "@/components/site/hours";
import { Address, ContactLinks, MapEmbed } from "@/components/site/location";
import { PageHero } from "@/components/site/page-hero";
import { getSite } from "@/server/services/site";

export const metadata: Metadata = {
  title: "Contact & location",
  description: "Find Nexora Gaming in Kopar Khairane, Navi Mumbai: map, directions, opening hours and a contact form.",
};

export default async function ContactPage() {
  const site = await getSite();
  const { location } = site;
  const place = [location.area, location.city].filter(Boolean).join(", ");

  return (
    <>
      <PageHero
        eyebrow="Contact"
        title={place ? `Find us in ${location.area ?? place}.` : "Get in touch."}
        description="Drop in, get directions, or send us a message about group bookings and events."
      >
        <OpenNowBadge hours={site.hours} timezone={location.timezone} className="w-fit" />
      </PageHero>

      <div className="container-x grid gap-6 py-12 sm:py-16 lg:grid-cols-[1.2fr_1fr]">
        <div className="grid content-start gap-6">
          <MapEmbed site={site} className="h-80 sm:h-[26rem]" />
          <section aria-labelledby="reach" className="panel grid gap-5 p-6 sm:p-7">
            <h2 id="reach" className="text-lg font-semibold">
              Where we are
            </h2>
            <Address site={site} className="text-foreground/90" />
            <ContactLinks site={site} />
          </section>
        </div>

        <div className="grid content-start gap-6">
          <section aria-labelledby="hours" className="panel p-6 sm:p-7">
            <h2 id="hours" className="mb-2 text-lg font-semibold">
              Opening hours
            </h2>
            <HoursTable hours={site.hours} timezone={location.timezone} />
          </section>

          <section aria-labelledby="send-message" className="panel relative p-6 sm:p-7">
            <h2 id="send-message" className="text-lg font-semibold">
              Send a message
            </h2>
            <p className="mt-1 mb-6 text-sm text-muted-foreground">
              Leave your number so the team can get back to you.
            </p>
            <ContactForm />
          </section>
        </div>
      </div>
    </>
  );
}
