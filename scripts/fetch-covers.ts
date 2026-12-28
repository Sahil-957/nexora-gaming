/**
 * Downloads the publishers' own cover art for the games in the database and
 * attaches it to each game (Game.coverImageUrl).
 *
 * The files go to public/uploads/covers/, which git ignores: the artwork
 * belongs to each publisher, so it is fetched per installation, not
 * redistributed with this repository. The owner can replace any cover from
 * the admin panel.
 *
 * Run: npx tsx --conditions=react-server scripts/fetch-covers.ts
 */
import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";

/** Where each title's cover comes from: a Steam store app id (portrait box art) or a Wikipedia article. */
const SOURCES: Record<string, { steam?: number; wiki?: string }> = {
  "wwe-2k26": { steam: 3717070 },
  "grand-theft-auto-vi": { wiki: "Grand_Theft_Auto_VI" },
  "grand-theft-auto-v": { steam: 3240220, wiki: "Grand_Theft_Auto_V" },
  "uncharted-4-a-thief-s-end": { wiki: "Uncharted_4:_A_Thief's_End" },
  "uncharted-4-a-thiefs-end": { wiki: "Uncharted_4:_A_Thief's_End" },
  "ea-sports-fc-25": { steam: 2669320 },
  "tekken-8": { steam: 1778820 },
  "gran-turismo-7": { wiki: "Gran_Turismo_7" },
  "call-of-duty-modern-warfare-iii": { steam: 3595270, wiki: "Call_of_Duty:_Modern_Warfare_III_(2023_video_game)" },
  "it-takes-two": { steam: 1426210 },
  "mortal-kombat-1": { steam: 1971870 },
};

const UA = { "user-agent": "cover-fetch/1.0" };

async function get(url: string) {
  const res = await fetch(url, { headers: UA });
  if (!res.ok) return null;
  const type = res.headers.get("content-type") ?? "";
  if (!type.startsWith("image/")) return null;
  return { bytes: Buffer.from(await res.arrayBuffer()), ext: type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg" };
}

async function fromSteam(id: number) {
  for (const file of ["library_600x900_2x.jpg", "library_600x900.jpg"]) {
    for (const host of ["https://shared.steamstatic.com/store_item_assets/steam/apps", "https://cdn.cloudflare.steamstatic.com/steam/apps"]) {
      const img = await get(`${host}/${id}/${file}`);
      if (img) return img;
    }
  }
  // Newer store pages keep their artwork under a per-game path that only the store API reveals.
  const input = JSON.stringify({ ids: [{ appid: id }], context: { language: "english", country_code: "US" }, data_request: { include_assets: true } });
  const res = await fetch(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1?input_json=${encodeURIComponent(input)}`, { headers: UA });
  if (!res.ok) return null;
  type Assets = { asset_url_format?: string; library_capsule_2x?: string; library_capsule?: string };
  const assets = ((await res.json()) as { response?: { store_items?: { assets?: Assets }[] } }).response?.store_items?.[0]?.assets;
  const name = assets?.library_capsule_2x ?? assets?.library_capsule;
  if (!assets?.asset_url_format || !name) return null;
  return get(`https://shared.steamstatic.com/store_item_assets/${assets.asset_url_format.replace("${FILENAME}", name)}`);
}

async function fromWikipedia(title: string) {
  const api = `https://en.wikipedia.org/w/api.php?action=query&format=json&prop=pageimages&piprop=original&pilicense=any&titles=${encodeURIComponent(title)}`;
  const res = await fetch(api, { headers: UA });
  if (!res.ok) return null;
  const pages = ((await res.json()) as { query?: { pages?: Record<string, { original?: { source: string } }> } }).query?.pages ?? {};
  const src = Object.values(pages)[0]?.original?.source;
  return src ? get(src) : null;
}

async function main() {
  const dir = path.join(process.cwd(), "public", "uploads", "covers");
  await mkdir(dir, { recursive: true });
  const games = await db.game.findMany({ select: { id: true, slug: true, title: true } });
  for (const game of games) {
    const source = SOURCES[game.slug];
    if (!source) {
      console.log(`skip  ${game.title} (no source listed for "${game.slug}")`);
      continue;
    }
    const img = (source.steam ? await fromSteam(source.steam) : null) ?? (source.wiki ? await fromWikipedia(source.wiki) : null);
    if (!img) {
      console.log(`FAIL  ${game.title}`);
      continue;
    }
    const file = `${game.slug}.${img.ext}`;
    await writeFile(path.join(dir, file), img.bytes);
    await db.game.update({ where: { id: game.id }, data: { coverImageUrl: `/uploads/covers/${file}` } });
    console.log(`ok    ${game.title} → /uploads/covers/${file} (${Math.round(img.bytes.length / 1024)} KB)`);
  }
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
