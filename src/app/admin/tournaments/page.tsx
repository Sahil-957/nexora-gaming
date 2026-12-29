import type { Metadata } from "next";
import { Plus, Trash2 } from "lucide-react";
import { ActionButton, ActionForm, FormField, Submit } from "@/components/admin/action-form";
import { Check, Disclosure } from "@/components/admin/controls";
import { PageHeader, Section } from "@/components/admin/page-header";
import { Pill } from "@/components/shared/status";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import { formatDateTime, localParts, minutesToInput } from "@/lib/time";
import { deleteTournament, saveTournament, toggleTournament } from "@/server/actions/admin/tournaments";

export const metadata: Metadata = { title: "Tournaments" };
export const instant = false;

type Values = {
  id: string;
  title: string;
  gameId: string | null;
  date: string;
  time: string;
  format: string | null;
  entryFee: number | null;
  prize: string | null;
  maxEntries: number | null;
  registerInfo: string | null;
  description: string | null;
  isPublished: boolean;
};

function TournamentForm({ item, games, currency }: { item?: Values; games: { id: string; title: string }[]; currency: string }) {
  const key = item?.id ?? "new";
  return (
    <ActionForm action={saveTournament} resetOnSuccess={!item} closeOnSuccess className="grid gap-4">
      {item && <input type="hidden" name="id" value={item.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Title" name="title" id={`title-${key}`}>
          <input id={`title-${key}`} name="title" defaultValue={item?.title} maxLength={100} className="field-input" />
        </FormField>
        <FormField label="Game" name="gameId" id={`game-${key}`} hint="Its cover is shown with the tournament.">
          <select id={`game-${key}`} name="gameId" defaultValue={item?.gameId ?? ""} className="field-input">
            <option value="">No specific game</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Date" name="date" id={`date-${key}`}>
          <input id={`date-${key}`} name="date" type="date" defaultValue={item?.date} className="field-input" />
        </FormField>
        <FormField label="Start time" name="time" id={`time-${key}`}>
          <input id={`time-${key}`} name="time" type="time" defaultValue={item?.time} className="field-input" />
        </FormField>
        <FormField label="Format (optional)" name="format" id={`format-${key}`} hint="e.g. 2 v 2 knockout.">
          <input id={`format-${key}`} name="format" defaultValue={item?.format ?? ""} maxLength={80} className="field-input" />
        </FormField>
        <FormField label={`Entry fee (${currency}, optional)`} name="entryFee" id={`fee-${key}`} hint="Leave empty if not decided; enter 0 for free entry.">
          <input id={`fee-${key}`} name="entryFee" inputMode="decimal" defaultValue={item?.entryFee ?? ""} className="field-input" />
        </FormField>
        <FormField label="Prize (optional)" name="prize" id={`prize-${key}`}>
          <input id={`prize-${key}`} name="prize" defaultValue={item?.prize ?? ""} maxLength={160} className="field-input" />
        </FormField>
        <FormField label="Places (optional)" name="maxEntries" id={`places-${key}`} hint="How many players or teams can enter.">
          <input id={`places-${key}`} name="maxEntries" inputMode="numeric" defaultValue={item?.maxEntries ?? ""} className="field-input" />
        </FormField>
      </div>
      <FormField label="How to register (optional)" name="registerInfo" id={`register-${key}`} hint="Shown to customers as written, e.g. a phone or WhatsApp number.">
        <input id={`register-${key}`} name="registerInfo" defaultValue={item?.registerInfo ?? ""} maxLength={300} className="field-input" />
      </FormField>
      <FormField label="Details (optional)" name="description" id={`details-${key}`}>
        <textarea id={`details-${key}`} name="description" defaultValue={item?.description ?? ""} maxLength={600} className="field-input min-h-20" />
      </FormField>
      <Check name="isPublished" defaultChecked={item?.isPublished ?? true} label="Show on the home page" />
      <div>
        <Submit variant={item ? "default" : "secondary"} size="default">
          {item ? "Save" : "Add tournament"}
        </Submit>
      </div>
    </ActionForm>
  );
}

export default async function TournamentsPage() {
  await requirePermission("games.manage");

  const [rows, games, location] = await Promise.all([
    db.tournament.findMany({ orderBy: { startsAt: "asc" }, include: { game: { select: { title: true } } } }),
    db.game.findMany({ orderBy: { title: "asc" }, select: { id: true, title: true } }),
    db.location.findFirst({ where: { isPrimary: true }, select: { timezone: true, settings: { select: { currency: true } } } }),
  ]);
  const currency = location?.settings?.currency ?? "INR";
  const tz = location?.timezone ?? "Asia/Kolkata";
  const now = new Date();

  return (
    <>
      <PageHeader title="Tournaments" description="Tournaments you host. The home page shows a Tournaments section only while at least one published tournament is still to come." />

      <Section title="All tournaments" description="Soonest first. Past tournaments stay here until you delete them, but are no longer shown publicly.">
        <div className="grid gap-2">
          {rows.length === 0 && <p className="text-sm text-muted-foreground">No tournaments yet. The home page has no Tournaments section until you add one.</p>}
          {rows.map((t) => {
            const local = localParts(t.startsAt, tz);
            const values: Values = {
              id: t.id,
              title: t.title,
              gameId: t.gameId,
              date: local.dateStr,
              time: minutesToInput(local.minutes),
              format: t.format,
              entryFee: t.entryFee === null ? null : Number(t.entryFee),
              prize: t.prize,
              maxEntries: t.maxEntries,
              registerInfo: t.registerInfo,
              description: t.description,
              isPublished: t.isPublished,
            };
            const past = t.startsAt < now;
            return (
              <Disclosure
                key={t.id}
                summary={
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium">{t.title}</span>
                    <span className="text-muted-foreground">
                      {formatDateTime(t.startsAt, tz)}
                      {t.game ? ` · ${t.game.title}` : ""}
                      {values.entryFee !== null ? ` · ${values.entryFee === 0 ? "Free entry" : formatMoney(values.entryFee, currency)}` : ""}
                    </span>
                    {past ? <Pill>Finished</Pill> : t.isPublished ? <Pill tone="success">Showing</Pill> : <Pill>Hidden</Pill>}
                  </div>
                }
              >
                <div className="grid gap-4">
                  <TournamentForm item={values} games={games} currency={currency} />
                  <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                    <ActionButton action={toggleTournament} fields={{ id: t.id }}>
                      {t.isPublished ? "Hide" : "Show"}
                    </ActionButton>
                    <ActionButton action={deleteTournament} fields={{ id: t.id }} confirm={`Delete “${t.title}”?`} variant="destructive">
                      <Trash2 aria-hidden /> Delete
                    </ActionButton>
                  </div>
                </div>
              </Disclosure>
            );
          })}
          <Disclosure
            className="border-dashed"
            summary={
              <span className="flex items-center gap-2 font-medium">
                <Plus className="size-4" aria-hidden /> Add tournament
              </span>
            }
          >
            <TournamentForm games={games} currency={currency} />
          </Disclosure>
        </div>
      </Section>
    </>
  );
}
