import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { ActionButton, ActionForm, FormField, Submit } from "@/components/admin/action-form";
import { Check, Disclosure } from "@/components/admin/controls";
import { PageHeader, Section } from "@/components/admin/page-header";
import { EmptyState, Pill, StatusPill } from "@/components/shared/status";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/time";
import {
  addConsole,
  deleteStation,
  logMaintenance,
  removeConsole,
  setStationGames,
  setStationStatus,
  updateMaintenance,
} from "@/server/actions/admin/stations";
import { StationForm } from "../station-form";

export const metadata: Metadata = { title: "Edit station" };
export const instant = false;

const STATUS_OPTIONS = [
  { value: "AVAILABLE", label: "Available", hint: "Open for bookings" },
  { value: "MAINTENANCE", label: "Maintenance", hint: "Temporarily out of service" },
  { value: "DISABLED", label: "Disabled", hint: "Hidden from the site" },
] as const;

export default async function StationPage(props: PageProps<"/admin/stations/[id]">) {
  await requirePermission("stations.manage");
  const { id } = await props.params;
  const { created } = await props.searchParams;

  const [station, games, location] = await Promise.all([
    db.gamingStation.findUnique({
      where: { id },
      include: {
        consoles: { orderBy: { createdAt: "asc" } },
        games: { select: { gameId: true } },
        maintenance: {
          orderBy: [{ reportedAt: "desc" }],
          take: 30,
          include: {
            console: { select: { platform: true, model: true } },
            reportedBy: { select: { profile: { select: { fullName: true } } } },
          },
        },
        _count: { select: { bookings: true } },
      },
    }),
    db.game.findMany({
      orderBy: [{ title: "asc" }],
      select: { id: true, title: true, platform: true, isAvailable: true },
    }),
    db.location.findFirst({ where: { isPrimary: true }, select: { timezone: true, settings: { select: { currency: true } } } }),
  ]);
  if (!station) notFound();

  const currency = location?.settings?.currency ?? "INR";
  const tz = location?.timezone ?? "Asia/Kolkata";
  const assigned = new Set(station.games.map((g) => g.gameId));
  const openIssues = station.maintenance.filter((m) => m.status !== "RESOLVED");
  const resolvedIssues = station.maintenance.filter((m) => m.status === "RESOLVED");

  return (
    <>
      <PageHeader
        title={station.name}
        description={`Public link name: ${station.slug}`}
        back={{ href: "/admin/stations", label: "Stations" }}
        actions={<StatusPill status={station.status} />}
      />

      {created && (
        <p className="mb-6 rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-success" role="status">
          Station created. Add its hardware and choose its games below.
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-6">
          <Section title="Details and pricing">
            <StationForm
              currency={currency}
              station={{
                id: station.id,
                name: station.name,
                type: station.type,
                description: station.description,
                capacity: station.capacity,
                includedPlayers: station.includedPlayers,
                hourlyRate: station.hourlyRate === null ? null : Number(station.hourlyRate),
                extraPlayerRate: station.extraPlayerRate === null ? null : Number(station.extraPlayerRate),
                isBookableOnline: station.isBookableOnline,
                sortOrder: station.sortOrder,
              }}
            />
          </Section>

          <Section
            title="Games on this station"
            description="Customers see these when they pick this station. Manage the catalogue under Games."
          >
            {games.length === 0 ? (
              <EmptyState
                title="No games in the catalogue yet"
                description="Add games first, then assign them here."
                action={
                  <Link href="/admin/games/new" className="text-sm text-volt underline-offset-4 hover:underline">
                    Add a game
                  </Link>
                }
              />
            ) : (
              <ActionForm action={setStationGames} className="grid gap-5">
                <input type="hidden" name="stationId" value={station.id} />
                <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {games.map((game) => (
                    <Check
                      key={game.id}
                      name="gameIds"
                      value={game.id}
                      defaultChecked={assigned.has(game.id)}
                      label={game.title}
                      hint={[game.platform, game.isAvailable ? null : "Hidden from the catalogue"].filter(Boolean).join(" · ") || undefined}
                    />
                  ))}
                </div>
                <div>
                  <Submit>Save games</Submit>
                </div>
              </ActionForm>
            )}
          </Section>
        </div>

        <div className="grid content-start gap-6">
          <Section title="Status" description="Changes apply to the booking page immediately.">
            <div className="grid gap-2">
              {STATUS_OPTIONS.map((option) => {
                const current = station.status === option.value;
                return (
                  <div
                    key={option.value}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 ${current ? "border-volt/40 bg-volt/10" : "border-line"}`}
                  >
                    <div>
                      <p className="text-sm font-medium">{option.label}</p>
                      <p className="text-xs text-muted-foreground">{option.hint}</p>
                    </div>
                    {current ? (
                      <Pill tone="volt">Current</Pill>
                    ) : (
                      <ActionButton
                        action={setStationStatus}
                        fields={{ id: station.id, status: option.value }}
                        confirm={option.value === "DISABLED" ? "Disable this station? It will disappear from the public site." : undefined}
                      >
                        Set
                      </ActionButton>
                    )}
                  </div>
                );
              })}
            </div>
          </Section>

          <Section title="Hardware" description="Consoles, PCs or rigs at this station.">
            <div className="grid gap-3">
              {station.consoles.length === 0 && (
                <p className="text-sm text-muted-foreground">Nothing listed yet. Add the console or PC so customers know what they are booking.</p>
              )}
              {station.consoles.map((c) => (
                <div key={c.id} className="flex items-start justify-between gap-3 rounded-xl border border-line px-4 py-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">
                      {c.platform}
                      {c.model ? <span className="font-normal text-muted-foreground"> · {c.model}</span> : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {c.controllers} controller{c.controllers === 1 ? "" : "s"}
                      {c.serialNumber ? ` · S/N ${c.serialNumber}` : ""}
                    </p>
                    {c.notes && <p className="mt-1 text-xs text-muted-foreground">{c.notes}</p>}
                  </div>
                  <ActionButton
                    action={removeConsole}
                    fields={{ id: c.id }}
                    confirm={`Remove ${c.platform} from this station?`}
                    variant="ghost"
                    size="icon-sm"
                    title="Remove"
                  >
                    <Trash2 aria-hidden />
                    <span className="sr-only">Remove {c.platform}</span>
                  </ActionButton>
                </div>
              ))}

              <Disclosure summary={<span className="font-medium">Add hardware</span>} defaultOpen={station.consoles.length === 0}>
                <ActionForm action={addConsole} resetOnSuccess className="grid gap-4">
                  <input type="hidden" name="stationId" value={station.id} />
                  <FormField label="Platform" name="platform" hint="e.g. PlayStation 5, Gaming PC, Racing simulator">
                    <input id="platform" name="platform" maxLength={60} className="field-input" />
                  </FormField>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Model (optional)" name="model">
                      <input id="model" name="model" maxLength={60} className="field-input" />
                    </FormField>
                    <FormField label="Controllers" name="controllers">
                      <input id="controllers" name="controllers" type="number" min={0} max={20} defaultValue={2} className="field-input" />
                    </FormField>
                  </div>
                  <FormField label="Serial number (optional)" name="serialNumber">
                    <input id="serialNumber" name="serialNumber" maxLength={60} className="field-input" />
                  </FormField>
                  <FormField label="Notes (optional)" name="notes" id="console-notes">
                    <input id="console-notes" name="notes" maxLength={300} className="field-input" />
                  </FormField>
                  <div>
                    <Submit variant="secondary">Add hardware</Submit>
                  </div>
                </ActionForm>
              </Disclosure>
            </div>
          </Section>

          <Section title="Maintenance" description="Log problems and track them until fixed.">
            <div className="grid gap-3">
              {openIssues.length === 0 && <p className="text-sm text-muted-foreground">No open issues.</p>}
              {openIssues.map((m) => (
                <Disclosure
                  key={m.id}
                  summary={
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{m.title}</span>
                      <StatusPill status={m.severity} />
                      <StatusPill status={m.status} />
                    </div>
                  }
                >
                  <div className="grid gap-3 text-sm">
                    {m.description && <p className="text-muted-foreground">{m.description}</p>}
                    <p className="text-xs text-muted-foreground">
                      Reported {formatDateTime(m.reportedAt, tz)}
                      {m.reportedBy?.profile?.fullName ? ` by ${m.reportedBy.profile.fullName}` : ""}
                      {m.console ? ` · ${m.console.platform}${m.console.model ? ` ${m.console.model}` : ""}` : ""}
                    </p>
                    <ActionForm action={updateMaintenance} className="grid gap-3">
                      <input type="hidden" name="id" value={m.id} />
                      <FormField label="Resolution note (when resolving)" name="resolutionNote" id={`note-${m.id}`}>
                        <textarea id={`note-${m.id}`} name="resolutionNote" maxLength={1000} className="field-input min-h-16" />
                      </FormField>
                      {station.status === "MAINTENANCE" && (
                        <Check name="setAvailable" defaultChecked label="Set the station back to Available when the last issue is resolved" />
                      )}
                      <div className="flex flex-wrap gap-2">
                        <Submit name="status" value="RESOLVED" size="default">
                          Mark resolved
                        </Submit>
                        {m.status === "OPEN" && (
                          <Submit name="status" value="IN_PROGRESS" variant="outline" size="default">
                            Mark in progress
                          </Submit>
                        )}
                      </div>
                    </ActionForm>
                  </div>
                </Disclosure>
              ))}

              <Disclosure summary={<span className="font-medium">Log an issue</span>}>
                <ActionForm action={logMaintenance} resetOnSuccess closeOnSuccess className="grid gap-4">
                  <input type="hidden" name="stationId" value={station.id} />
                  <FormField label="What is wrong?" name="title" id="issue-title">
                    <input id="issue-title" name="title" maxLength={100} placeholder="e.g. Controller 2 drifting" className="field-input" />
                  </FormField>
                  <FormField label="Details (optional)" name="description" id="issue-description">
                    <textarea id="issue-description" name="description" maxLength={1000} className="field-input min-h-16" />
                  </FormField>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Severity" name="severity">
                      <select id="severity" name="severity" defaultValue="MEDIUM" className="field-input">
                        <option value="LOW">Low</option>
                        <option value="MEDIUM">Medium</option>
                        <option value="HIGH">High</option>
                      </select>
                    </FormField>
                    <FormField label="Hardware (optional)" name="consoleId">
                      <select id="consoleId" name="consoleId" defaultValue="" className="field-input">
                        <option value="">Whole station</option>
                        {station.consoles.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.platform}
                            {c.model ? ` · ${c.model}` : ""}
                          </option>
                        ))}
                      </select>
                    </FormField>
                  </div>
                  {station.status === "AVAILABLE" && (
                    <Check name="setMaintenance" label="Also set the station to Maintenance" hint="Stops new bookings until you set it back to Available." />
                  )}
                  <div>
                    <Submit variant="secondary">Log issue</Submit>
                  </div>
                </ActionForm>
              </Disclosure>

              {resolvedIssues.length > 0 && (
                <Disclosure summary={<span className="text-muted-foreground">Resolved ({resolvedIssues.length})</span>}>
                  <ul className="grid gap-3 text-sm">
                    {resolvedIssues.map((m) => (
                      <li key={m.id} className="grid gap-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium">{m.title}</span>
                          <ActionButton action={updateMaintenance} fields={{ id: m.id, status: "OPEN" }} variant="ghost" size="xs">
                            Reopen
                          </ActionButton>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Resolved {m.resolvedAt ? formatDateTime(m.resolvedAt, tz) : ""}
                          {m.resolutionNote ? ` — ${m.resolutionNote}` : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                </Disclosure>
              )}
            </div>
          </Section>

          <Section title="Delete station">
            {station._count.bookings > 0 ? (
              <p className="text-sm text-muted-foreground">
                This station has {station._count.bookings} booking{station._count.bookings === 1 ? "" : "s"} in its history, so it
                cannot be deleted. Set its status to <span className="text-foreground">Disabled</span> to hide it instead.
              </p>
            ) : (
              <div className="grid gap-3">
                <p className="text-sm text-muted-foreground">This station has no bookings and can be removed permanently.</p>
                <div>
                  <ActionButton
                    action={deleteStation}
                    fields={{ id: station.id }}
                    confirm={`Delete ${station.name} permanently?`}
                    variant="destructive"
                    size="default"
                  >
                    <Trash2 aria-hidden /> Delete station
                  </ActionButton>
                </div>
              </div>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
