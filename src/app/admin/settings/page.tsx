import type { Metadata } from "next";
import { AlertTriangle, UserPlus } from "lucide-react";
import { ActionButton, ActionForm, FormField, Submit } from "@/components/admin/action-form";
import { Check, Disclosure } from "@/components/admin/controls";
import { PageHeader, Section } from "@/components/admin/page-header";
import { Pill } from "@/components/shared/status";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { displayPhone } from "@/lib/format";
import { DAY_NAMES, formatDateTime, minutesLabel, minutesToInput } from "@/lib/time";
import {
  saveBookingRules,
  saveBusinessProfile,
  saveContact,
  saveLocation,
  saveOpeningHours,
} from "@/server/actions/admin/settings";
import { addTeamMember, resetTeamPassword, setTeamMemberStatus } from "@/server/actions/admin/team";

export const metadata: Metadata = { title: "Settings" };
export const instant = false;

const SECTIONS = [
  { id: "profile", label: "Business profile" },
  { id: "contact", label: "Contact" },
  { id: "location", label: "Location" },
  { id: "hours", label: "Opening hours" },
  { id: "rules", label: "Booking rules" },
  { id: "team", label: "Team" },
];

export default async function SettingsPage() {
  const viewer = await requirePermission("settings.manage");

  const [location, team] = await Promise.all([
    db.location.findFirst({
      where: { isPrimary: true },
      include: { settings: true, operatingHours: { orderBy: { dayOfWeek: "asc" } } },
    }),
    db.user.findMany({
      where: { role: { key: { in: ["ADMIN", "STAFF"] } } },
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        email: true,
        status: true,
        lastLoginAt: true,
        role: { select: { key: true, name: true } },
        profile: { select: { fullName: true } },
      },
    }),
  ]);

  if (!location || !location.settings) {
    return (
      <>
        <PageHeader title="Settings" />
        <p className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          The venue record is missing. Run <code className="font-mono">npm run db:seed</code> and reload this page.
        </p>
      </>
    );
  }

  const s = location.settings;
  const tz = location.timezone;
  const hours = Array.from({ length: 7 }, (_, day) => {
    const row = location.operatingHours.find((h) => h.dayOfWeek === day);
    return { day, isClosed: row?.isClosed ?? false, opensAt: row?.opensAt ?? 600, closesAt: row?.closesAt ?? 1380 };
  });
  // Monday first reads more naturally for a weekly schedule.
  const orderedHours = [...hours.slice(1), hours[0]];

  const missing: string[] = [];
  if (!s.phone) missing.push("a phone number");
  if (!location.addressLine) missing.push("the street address");

  return (
    <>
      <PageHeader
        title="Settings"
        description="Everything customers see about the business, and the rules the booking calendar follows. Changes go live immediately."
      />

      {missing.length > 0 && (
        <div className="mb-6 flex gap-3 rounded-2xl border border-warning/25 bg-warning/[0.06] p-4 text-sm" role="status">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <div className="grid gap-1">
            <p className="font-medium">Some details are still placeholders</p>
            <p className="text-muted-foreground">
              Add {missing.join(" and ")}, and check the{" "}
              <a href="#hours" className="text-foreground underline underline-offset-4">
                opening hours
              </a>
              : they were pre-filled with 10:00 AM – 11:00 PM every day so the booking calendar works, and are not
              Nexora’s confirmed hours.
            </p>
          </div>
        </div>
      )}

      <nav aria-label="Settings sections" className="mb-6 flex flex-wrap gap-2">
        {SECTIONS.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            className="rounded-full border border-line px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-white/20 hover:text-foreground"
          >
            {section.label}
          </a>
        ))}
      </nav>

      <div className="grid max-w-4xl gap-6">
        {/* ───────────── Business profile ───────────── */}
        <div id="profile" className="scroll-mt-20">
          <Section title="Business profile" description="Wording used across the public site.">
            <ActionForm action={saveBusinessProfile} className="grid gap-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Business name" name="businessName">
                  <input id="businessName" name="businessName" defaultValue={s.businessName} maxLength={80} className="field-input" />
                </FormField>
                <FormField label="Tagline (optional)" name="tagline" hint="One short line under the name.">
                  <input id="tagline" name="tagline" defaultValue={s.tagline ?? ""} maxLength={140} className="field-input" />
                </FormField>
              </div>
              <FormField label="Home page headline (optional)" name="heroHeadline" hint="Leave empty to use the default headline.">
                <input id="heroHeadline" name="heroHeadline" defaultValue={s.heroHeadline ?? ""} maxLength={120} className="field-input" />
              </FormField>
              <FormField label="Home page sub-headline (optional)" name="heroSubline">
                <textarea id="heroSubline" name="heroSubline" defaultValue={s.heroSubline ?? ""} maxLength={240} className="field-input min-h-16" />
              </FormField>
              <FormField label="About Nexora (optional)" name="about" hint="A paragraph or two for the About section.">
                <textarea id="about" name="about" defaultValue={s.about ?? ""} maxLength={2000} className="field-input min-h-32" />
              </FormField>
              <FormField label="Announcement bar (optional)" name="announcement" hint="A short notice shown at the top of the site, e.g. a holiday closure. Leave empty to hide it.">
                <input id="announcement" name="announcement" defaultValue={s.announcement ?? ""} maxLength={200} className="field-input" />
              </FormField>
              <div>
                <Submit>Save profile</Submit>
              </div>
            </ActionForm>
          </Section>
        </div>

        {/* ───────────── Contact ───────────── */}
        <div id="contact" className="scroll-mt-20">
          <Section title="Contact" description="Shown on the contact page and in the footer. Empty fields are simply hidden.">
            <ActionForm action={saveContact} className="grid gap-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Phone" name="phone" hint="10-digit Indian mobile number.">
                  <input id="phone" name="phone" type="tel" inputMode="tel" defaultValue={s.phone ? displayPhone(s.phone) : ""} placeholder="Not set" className="field-input" />
                </FormField>
                <FormField label="WhatsApp" name="whatsapp" hint="If different from the phone number.">
                  <input id="whatsapp" name="whatsapp" type="tel" inputMode="tel" defaultValue={s.whatsapp ? displayPhone(s.whatsapp) : ""} placeholder="Not set" className="field-input" />
                </FormField>
                <FormField label="Email" name="email">
                  <input id="email" name="email" type="email" defaultValue={s.email ?? ""} placeholder="Not set" className="field-input" />
                </FormField>
                <FormField label="Instagram link" name="instagramUrl">
                  <input id="instagramUrl" name="instagramUrl" type="url" defaultValue={s.instagramUrl ?? ""} placeholder="https://www.instagram.com/…" className="field-input" />
                </FormField>
              </div>
              <FormField label="Google Maps link" name="googleMapsUrl" hint="The share link to the venue’s Google Maps listing. Used for the Directions button.">
                <input id="googleMapsUrl" name="googleMapsUrl" type="url" defaultValue={s.googleMapsUrl ?? ""} placeholder="https://www.google.com/maps/…" className="field-input" />
              </FormField>
              <div>
                <Submit>Save contact details</Submit>
              </div>
            </ActionForm>
          </Section>
        </div>

        {/* ───────────── Location ───────────── */}
        <div id="location" className="scroll-mt-20">
          <Section title="Location" description={`Time zone: ${tz}.`}>
            <ActionForm action={saveLocation} className="grid gap-5">
              <FormField label="Street address" name="addressLine" hint="Shop number, building and street.">
                <input id="addressLine" name="addressLine" defaultValue={location.addressLine ?? ""} maxLength={200} placeholder="Not set" className="field-input" />
              </FormField>
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Area" name="area">
                  <input id="area" name="area" defaultValue={location.area ?? ""} maxLength={80} className="field-input" />
                </FormField>
                <FormField label="City" name="city">
                  <input id="city" name="city" defaultValue={location.city ?? ""} maxLength={80} className="field-input" />
                </FormField>
                <FormField label="State" name="state">
                  <input id="state" name="state" defaultValue={location.state ?? ""} maxLength={80} className="field-input" />
                </FormField>
                <FormField label="PIN code" name="postalCode">
                  <input id="postalCode" name="postalCode" inputMode="numeric" defaultValue={location.postalCode ?? ""} maxLength={6} placeholder="Not set" className="field-input" />
                </FormField>
                <FormField label="Latitude (optional)" name="latitude" hint="For a precise map pin.">
                  <input id="latitude" name="latitude" inputMode="decimal" defaultValue={location.latitude ?? ""} className="field-input" />
                </FormField>
                <FormField label="Longitude (optional)" name="longitude">
                  <input id="longitude" name="longitude" inputMode="decimal" defaultValue={location.longitude ?? ""} className="field-input" />
                </FormField>
              </div>
              <div>
                <Submit>Save location</Submit>
              </div>
            </ActionForm>
          </Section>
        </div>

        {/* ───────────── Opening hours ───────────── */}
        <div id="hours" className="scroll-mt-20">
          <Section
            title="Opening hours"
            description="The booking calendar only offers slots inside these hours. If closing is at or before opening (e.g. 6:00 PM to 2:00 AM), it is treated as closing after midnight."
          >
            <ActionForm action={saveOpeningHours} className="grid gap-4">
              <div className="grid gap-2">
                {orderedHours.map((h) => (
                  <fieldset key={h.day} className="grid gap-3 rounded-xl border border-line px-4 py-3 sm:grid-cols-[7rem_1fr_1fr_auto] sm:items-end">
                    <legend className="sr-only">{DAY_NAMES[h.day]}</legend>
                    <div className="sm:pb-2.5">
                      <p className="text-sm font-medium" aria-hidden>
                        {DAY_NAMES[h.day]}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {h.isClosed ? "Closed" : `${minutesLabel(h.opensAt)} – ${minutesLabel(h.closesAt)}${h.closesAt > 1440 ? " (next day)" : ""}`}
                      </p>
                    </div>
                    <FormField label="Opens" name={`opens_${h.day}`}>
                      <input id={`opens_${h.day}`} name={`opens_${h.day}`} type="time" step={900} defaultValue={minutesToInput(h.opensAt)} className="field-input" />
                    </FormField>
                    <FormField label="Closes" name={`closes_${h.day}`}>
                      <input id={`closes_${h.day}`} name={`closes_${h.day}`} type="time" step={900} defaultValue={minutesToInput(h.closesAt)} className="field-input" />
                    </FormField>
                    <Check name={`closed_${h.day}`} defaultChecked={h.isClosed} label="Closed" className="sm:pb-3" />
                  </fieldset>
                ))}
              </div>
              <div>
                <Submit>Save opening hours</Submit>
              </div>
            </ActionForm>
          </Section>
        </div>

        {/* ───────────── Booking rules ───────────── */}
        <div id="rules" className="scroll-mt-20">
          <Section title="Booking rules" description="How online booking behaves for customers.">
            <ActionForm action={saveBookingRules} className="grid gap-5">
              <Check
                name="onlineBookingEnabled"
                defaultChecked={s.onlineBookingEnabled}
                label="Accept online bookings"
                hint="Switch off to pause online booking. Staff can still add walk-ins."
              />
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Slot length" name="slotIntervalMinutes" hint="Start times are offered at this interval.">
                  <select id="slotIntervalMinutes" name="slotIntervalMinutes" defaultValue={String(s.slotIntervalMinutes)} className="field-input">
                    <option value="15">Every 15 minutes</option>
                    <option value="30">Every 30 minutes</option>
                    <option value="60">Every hour</option>
                  </select>
                </FormField>
                <FormField label="Advance booking window (days)" name="maxAdvanceDays" hint="How far ahead customers can book. 0 means today only.">
                  <input id="maxAdvanceDays" name="maxAdvanceDays" type="number" inputMode="numeric" min={0} max={90} defaultValue={s.maxAdvanceDays} className="field-input" />
                </FormField>
                <FormField label="Shortest booking (minutes)" name="minBookingMinutes" hint="Must be a multiple of the slot length.">
                  <input id="minBookingMinutes" name="minBookingMinutes" type="number" inputMode="numeric" min={15} max={720} step={15} defaultValue={s.minBookingMinutes} className="field-input" />
                </FormField>
                <FormField label="Longest booking (minutes)" name="maxBookingMinutes" hint="Must be a multiple of the slot length.">
                  <input id="maxBookingMinutes" name="maxBookingMinutes" type="number" inputMode="numeric" min={15} max={720} step={15} defaultValue={s.maxBookingMinutes} className="field-input" />
                </FormField>
                <FormField label="Lead time (minutes)" name="leadTimeMinutes" hint="Minimum notice before a session starts. 0 allows booking the next slot.">
                  <input id="leadTimeMinutes" name="leadTimeMinutes" type="number" inputMode="numeric" min={0} max={1440} defaultValue={s.leadTimeMinutes} className="field-input" />
                </FormField>
              </div>
              <div className="grid gap-3">
                <Check
                  name="requireOtpForGuests"
                  defaultChecked={s.requireOtpForGuests}
                  label="Verify guests’ phone numbers with a one-time code"
                  hint="Recommended. Stops bookings made with someone else’s number."
                />
                <Check
                  name="membershipsEnabled"
                  defaultChecked={s.membershipsEnabled}
                  label="Show memberships on the pricing page"
                  hint="Add the membership options under Pricing & offers."
                />
              </div>
              <div>
                <Submit>Save booking rules</Submit>
              </div>
            </ActionForm>
          </Section>
        </div>

        {/* ───────────── Team ───────────── */}
        <div id="team" className="scroll-mt-20">
          <Section
            title="Team"
            description="Administrators have full access. Staff only see the floor view: today’s bookings, walk-ins and sessions."
          >
            <div className="grid gap-2">
              {team.map((member) => {
                const name = member.profile?.fullName || member.email || "Team member";
                const isSelf = member.id === viewer.id;
                return (
                  <Disclosure
                    key={member.id}
                    summary={
                      <div className="grid gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{name}</span>
                          {isSelf && <span className="text-xs text-muted-foreground">(you)</span>}
                          <Pill tone={member.role.key === "ADMIN" ? "volt" : "signal"}>{member.role.name}</Pill>
                          {member.status === "SUSPENDED" && <Pill tone="danger">Deactivated</Pill>}
                        </div>
                        <p className="text-xs break-all text-muted-foreground">
                          {member.email} · {member.lastLoginAt ? `last sign-in ${formatDateTime(member.lastLoginAt, tz)}` : "never signed in"}
                        </p>
                      </div>
                    }
                  >
                    <div className="grid gap-5">
                      <ActionForm
                        action={resetTeamPassword}
                        resetOnSuccess
                        className="grid gap-3"
                        confirm={isSelf ? "Change your own password? You will be signed out." : undefined}
                      >
                        <input type="hidden" name="id" value={member.id} />
                        <FormField label="Set a new password" name="password" id={`password-${member.id}`} hint="At least 10 characters. They are signed out of all devices.">
                          <input id={`password-${member.id}`} name="password" type="password" autoComplete="new-password" minLength={10} className="field-input" />
                        </FormField>
                        <div>
                          <Submit variant="secondary" size="default">
                            Change password
                          </Submit>
                        </div>
                      </ActionForm>
                      {!isSelf && (
                        <div className="border-t border-line pt-4">
                          {member.status === "ACTIVE" ? (
                            <ActionButton
                              action={setTeamMemberStatus}
                              fields={{ id: member.id, status: "SUSPENDED" }}
                              confirm={`Deactivate ${name}? They will be signed out and unable to sign in.`}
                              variant="destructive"
                            >
                              Deactivate account
                            </ActionButton>
                          ) : (
                            <ActionButton action={setTeamMemberStatus} fields={{ id: member.id, status: "ACTIVE" }}>
                              Reactivate account
                            </ActionButton>
                          )}
                        </div>
                      )}
                    </div>
                  </Disclosure>
                );
              })}

              <Disclosure
                className="border-dashed"
                summary={
                  <span className="flex items-center gap-2 font-medium">
                    <UserPlus className="size-4" aria-hidden /> Add a team member
                  </span>
                }
              >
                <ActionForm action={addTeamMember} resetOnSuccess closeOnSuccess className="grid gap-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Name" name="fullName">
                      <input id="fullName" name="fullName" maxLength={80} autoComplete="off" className="field-input" />
                    </FormField>
                    <FormField label="Role" name="role">
                      <select id="role" name="role" defaultValue="STAFF" className="field-input">
                        <option value="STAFF">Staff — floor view only</option>
                        <option value="ADMIN">Administrator — full access</option>
                      </select>
                    </FormField>
                    <FormField label="Email (used to sign in)" name="email" id="member-email">
                      <input id="member-email" name="email" type="email" autoComplete="off" className="field-input" />
                    </FormField>
                    <FormField label="Password" name="password" id="member-password" hint="At least 10 characters. Share it privately; they can ask you to reset it.">
                      <input id="member-password" name="password" type="password" autoComplete="new-password" minLength={10} className="field-input" />
                    </FormField>
                  </div>
                  <div>
                    <Submit variant="secondary" size="default">
                      Add team member
                    </Submit>
                  </div>
                </ActionForm>
              </Disclosure>
            </div>
          </Section>
        </div>
      </div>
    </>
  );
}
