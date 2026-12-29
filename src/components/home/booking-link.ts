/** Link into the booking page with everything chosen so far. */
export function bookHref(o: { slug: string; date?: string; duration?: number; start?: number; gameId?: string | null; players?: number }) {
  const params = new URLSearchParams({ station: o.slug });
  if (o.date && o.duration && o.start !== undefined) {
    params.set("date", o.date);
    params.set("duration", String(o.duration));
    params.set("start", String(o.start));
  }
  if (o.gameId) params.set("game", o.gameId);
  if (o.players && o.players > 1) params.set("players", String(o.players));
  return `/book?${params}`;
}
