"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImageUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const MAX_BYTES = 4 * 1024 * 1024;
const ACCEPT = ["image/jpeg", "image/png", "image/webp"];

/** Picks an image, checks it in the browser, then uploads it to the cover route. */
export function CoverUploader({ gameId, hasCover }: { gameId: string; hasCover: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ACCEPT.includes(file.type)) return setError("Upload a JPEG, PNG or WebP image.");
    if (file.size > MAX_BYTES) return setError("The image must be 4 MB or smaller.");
    setError(null);
    setUploading(true);

    try {
      const body = new FormData();
      body.set("cover", file);
      const response = await fetch(`/admin/games/${gameId}/cover`, { method: "POST", body });
      const result = (await response.json().catch(() => null)) as { ok: boolean; error?: string } | null;
      if (!response.ok || !result?.ok) {
        setError(result?.error ?? "The upload failed. Please try again.");
        return;
      }
      toast.success("Cover updated.");
      router.refresh();
    } catch {
      setError("The upload failed. Check your connection and try again.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="grid gap-2">
      <input
        ref={input}
        type="file"
        accept={ACCEPT.join(",")}
        onChange={onChange}
        className="sr-only"
        aria-label="Cover image file"
        tabIndex={-1}
      />
      <div>
        <Button type="button" variant="secondary" size="lg" disabled={uploading} onClick={() => input.current?.click()}>
          {uploading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImageUp aria-hidden />}
          {uploading ? "Uploading…" : hasCover ? "Replace cover" : "Upload cover"}
        </Button>
      </div>
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">JPEG, PNG or WebP, up to 4 MB. Portrait (3:4) works best.</p>
      )}
    </div>
  );
}
