import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Image storage for admin uploads.
 *
 * Files are written to `public/uploads/<folder>/` on the server's disk, which
 * works for a single self-hosted server. On serverless hosting (Vercel etc.)
 * the disk is read-only and not shared between instances: swap the bodies of
 * `saveImage` and `removeImage` for an object store (Vercel Blob, S3, R2) and
 * keep the same signatures. Callers only store the returned public URL.
 */

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

type ImageMime = keyof typeof TYPES;

/** Identifies the real format from the file's first bytes, ignoring what the browser claims. */
function sniff(bytes: Uint8Array): ImageMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && // RIFF
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50 // WEBP
  ) {
    return "image/webp";
  }
  return null;
}

export type SaveImageResult = { ok: true; url: string } | { ok: false; error: string };

const FOLDER_PATTERN = /^[a-z0-9-]+$/;

export async function saveImage(file: File, folder: string): Promise<SaveImageResult> {
  if (!FOLDER_PATTERN.test(folder)) return { ok: false, error: "Invalid upload folder." };
  if (file.size === 0) return { ok: false, error: "The file is empty." };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: "The image must be 4 MB or smaller." };
  if (!(file.type in TYPES)) return { ok: false, error: "Upload a JPEG, PNG or WebP image." };

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > MAX_IMAGE_BYTES) return { ok: false, error: "The image must be 4 MB or smaller." };

  const actual = sniff(bytes);
  if (!actual || actual !== file.type) {
    return { ok: false, error: "That file is not a valid JPEG, PNG or WebP image." };
  }

  const name = `${randomBytes(12).toString("hex")}.${TYPES[actual]}`;
  const directory = path.join(process.cwd(), "public", "uploads", folder);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, name), bytes, { flag: "wx" });
  return { ok: true, url: `/uploads/${folder}/${name}` };
}

/** Deletes a previously saved image. Ignores anything that is not one of our upload URLs. */
export async function removeImage(url: string | null | undefined) {
  if (!url) return;
  const match = /^\/uploads\/([a-z0-9-]+)\/([a-f0-9]{24}\.(?:jpg|png|webp))$/.exec(url);
  if (!match) return;
  try {
    await unlink(path.join(process.cwd(), "public", "uploads", match[1], match[2]));
  } catch {
    // Already gone: nothing to do.
  }
}
