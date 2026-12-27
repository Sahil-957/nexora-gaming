import { ActionForm, FormField, Submit } from "@/components/admin/action-form";
import { Check } from "@/components/admin/controls";
import { saveGame } from "@/server/actions/admin/games";

export type GameFormValues = {
  id?: string;
  title: string;
  description: string | null;
  categoryId: string | null;
  platform: string | null;
  minPlayers: number;
  maxPlayers: number;
  isFeatured: boolean;
  isAvailable: boolean;
  sortOrder: number;
};

export function GameForm({
  game,
  categories,
}: {
  game?: GameFormValues;
  categories: { id: string; name: string }[];
}) {
  return (
    <ActionForm action={saveGame} className="grid gap-5">
      {game?.id && <input type="hidden" name="id" value={game.id} />}
      <FormField label="Title" name="title">
        <input id="title" name="title" defaultValue={game?.title} maxLength={100} required className="field-input" />
      </FormField>

      <FormField label="Description" name="description" hint="Optional. One or two sentences customers will read in the catalogue.">
        <textarea id="description" name="description" defaultValue={game?.description ?? ""} maxLength={1000} className="field-input" />
      </FormField>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField label="Genre" name="categoryId">
          <select id="categoryId" name="categoryId" defaultValue={game?.categoryId ?? ""} className="field-input">
            <option value="">No genre</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Platform" name="platform" hint="Optional, e.g. PlayStation 5, PC.">
          <input id="platform" name="platform" defaultValue={game?.platform ?? ""} maxLength={80} className="field-input" />
        </FormField>
        <FormField label="Minimum players" name="minPlayers">
          <input id="minPlayers" name="minPlayers" type="number" inputMode="numeric" min={1} max={64} defaultValue={game?.minPlayers ?? 1} className="field-input" />
        </FormField>
        <FormField label="Maximum players" name="maxPlayers">
          <input id="maxPlayers" name="maxPlayers" type="number" inputMode="numeric" min={1} max={64} defaultValue={game?.maxPlayers ?? 1} className="field-input" />
        </FormField>
        <FormField label="Display order" name="sortOrder" hint="Lower numbers appear first.">
          <input id="sortOrder" name="sortOrder" type="number" inputMode="numeric" min={0} max={9999} defaultValue={game?.sortOrder ?? 0} className="field-input" />
        </FormField>
      </div>

      <div className="grid gap-3">
        <Check
          name="isAvailable"
          defaultChecked={game?.isAvailable ?? true}
          label="Available at the venue"
          hint="Untick to hide the game from the public catalogue without deleting it."
        />
        <Check name="isFeatured" defaultChecked={game?.isFeatured ?? false} label="Feature on the home page" />
      </div>

      <div>
        <Submit>{game?.id ? "Save changes" : "Add game"}</Submit>
      </div>
    </ActionForm>
  );
}
