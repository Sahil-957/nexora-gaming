import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";

/** The signed-in customer's favourite game ids (an empty list when signed out). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ signedIn: false, gameIds: [] });

  const favourites = await db.favouriteGame.findMany({
    where: { userId: user.id },
    select: { gameId: true },
  });
  return NextResponse.json(
    { signedIn: true, gameIds: favourites.map((f) => f.gameId) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
