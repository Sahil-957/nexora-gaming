/** Price calculation shared by the booking UI (as a preview) and the server (as the source of truth). */

export type RateCard = {
  hourlyRate: number | null;
  extraPlayerRate: number | null;
  includedPlayers: number;
};

export type Quote = {
  /** Null when the owner has not configured an hourly rate for the station. */
  subtotal: number | null;
  base: number | null;
  extraPlayers: number;
  extraPlayersCharge: number;
};

export function quote(rates: RateCard, players: number, durationMinutes: number): Quote {
  const extraPlayers = Math.max(0, players - rates.includedPlayers);
  if (rates.hourlyRate === null) {
    return { subtotal: null, base: null, extraPlayers, extraPlayersCharge: 0 };
  }
  const hours = durationMinutes / 60;
  const base = round2(rates.hourlyRate * hours);
  const extraPlayersCharge = round2((rates.extraPlayerRate ?? 0) * extraPlayers * hours);
  return { subtotal: round2(base + extraPlayersCharge), base, extraPlayers, extraPlayersCharge };
}

export function round2(value: number) {
  return Math.round(value * 100) / 100;
}
