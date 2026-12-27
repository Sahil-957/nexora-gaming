import { ActionForm, FormField, Submit } from "@/components/admin/action-form";
import { Check } from "@/components/admin/controls";
import { saveStation } from "@/server/actions/admin/stations";

export const STATION_TYPES = [
  { value: "CONSOLE", label: "Console" },
  { value: "PC", label: "PC" },
  { value: "VR", label: "VR" },
  { value: "SIMULATOR", label: "Simulator" },
  { value: "OTHER", label: "Other" },
] as const;

export type StationFormValues = {
  id?: string;
  name: string;
  type: string;
  description: string | null;
  capacity: number;
  includedPlayers: number;
  hourlyRate: number | null;
  extraPlayerRate: number | null;
  isBookableOnline: boolean;
  sortOrder: number;
};

export function StationForm({ station, currency }: { station?: StationFormValues; currency: string }) {
  return (
    <ActionForm action={saveStation} className="grid gap-5">
      {station?.id && <input type="hidden" name="id" value={station.id} />}
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label="Name" name="name" hint="Shown to customers, e.g. “PS5 Station 1”.">
          <input id="name" name="name" defaultValue={station?.name} maxLength={60} required className="field-input" />
        </FormField>
        <FormField label="Type" name="type">
          <select id="type" name="type" defaultValue={station?.type ?? "CONSOLE"} className="field-input">
            {STATION_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
      </div>

      <FormField label="Description" name="description" hint="Optional. A sentence about the setup: screen, seating, accessories.">
        <textarea id="description" name="description" defaultValue={station?.description ?? ""} maxLength={500} className="field-input" />
      </FormField>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label="Capacity (max players)" name="capacity">
          <input id="capacity" name="capacity" type="number" inputMode="numeric" min={1} max={20} defaultValue={station?.capacity ?? 2} className="field-input" />
        </FormField>
        <FormField label="Players included in the hourly rate" name="includedPlayers" hint="Players beyond this pay the extra-player rate.">
          <input id="includedPlayers" name="includedPlayers" type="number" inputMode="numeric" min={1} max={20} defaultValue={station?.includedPlayers ?? 1} className="field-input" />
        </FormField>
        <FormField label={`Hourly rate (${currency})`} name="hourlyRate" hint="Leave empty until you decide the price. Customers then see “price confirmed at the venue”.">
          <input id="hourlyRate" name="hourlyRate" inputMode="decimal" defaultValue={station?.hourlyRate ?? ""} placeholder="Not set" className="field-input" />
        </FormField>
        <FormField label={`Extra player rate per hour (${currency})`} name="extraPlayerRate" hint="Optional. Leave empty for no extra charge.">
          <input id="extraPlayerRate" name="extraPlayerRate" inputMode="decimal" defaultValue={station?.extraPlayerRate ?? ""} placeholder="Not set" className="field-input" />
        </FormField>
        <FormField label="Display order" name="sortOrder" hint="Lower numbers appear first.">
          <input id="sortOrder" name="sortOrder" type="number" inputMode="numeric" min={0} max={9999} defaultValue={station?.sortOrder ?? 0} className="field-input" />
        </FormField>
      </div>

      <Check
        name="isBookableOnline"
        defaultChecked={station?.isBookableOnline ?? true}
        label="Customers can book this station online"
        hint="When off, only staff can place bookings on it (walk-ins, phone bookings)."
      />

      <div>
        <Submit>{station?.id ? "Save changes" : "Create station"}</Submit>
      </div>
    </ActionForm>
  );
}
