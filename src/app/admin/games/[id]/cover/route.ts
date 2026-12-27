import { NextResponse, type NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { assertPermission, AuthorizationError } from "@/lib/auth/session";
import { audit } from "@/server/services/audit";
import { MAX_IMAGE_BYTES, removeImage, saveImage } from "@/server/services/admin-uploads";
import { TAGS } from "@/server/services/site";

/**
 * Cover image upload. A route handler rather than a server action because
 * server actions cap the request body at 1 MB by default.
 *
 * POST multipart/form-data with a `cover` file → { ok, url } or { ok: false, error }.
 */
export async function POST(request: NextRequest, context: RouteContext<"/admin/games/[id]/cover">) {
  let user;
  try {
    user = await assertPermission("games.manage");
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 403 });
    }
    throw error;
  }

  // Same-origin only (the session cookie is SameSite=Lax; this is a second guard).
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) {
    return NextResponse.json({ ok: false, error: "Cross-site uploads are not allowed." }, { status: 403 });
  }

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_IMAGE_BYTES + 64 * 1024) {
    return NextResponse.json({ ok: false, error: "The image must be 4 MB or smaller." }, { status: 413 });
  }

  const { id } = await context.params;
  const game = await db.game.findUnique({ where: { id }, select: { id: true, coverImageUrl: true } });
  if (!game) return NextResponse.json({ ok: false, error: "Game not found." }, { status: 404 });

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("cover");
  } catch {
    return NextResponse.json({ ok: false, error: "Could not read the upload." }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "Choose an image to upload." }, { status: 400 });
  }

  const saved = await saveImage(file, "games");
  if (!saved.ok) return NextResponse.json({ ok: false, error: saved.error }, { status: 400 });

  await db.game.update({ where: { id: game.id }, data: { coverImageUrl: saved.url } });
  await removeImage(game.coverImageUrl);
  await audit({ actorId: user.id, action: "game.cover_upload", entityType: "Game", entityId: game.id });

  // Expire immediately so the public catalogue shows the new cover on its next request.
  revalidateTag(TAGS.games, { expire: 0 });

  return NextResponse.json({ ok: true, url: saved.url });
}
