"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function SiteError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="container-x grid flex-1 place-items-center py-24 text-center">
      <div className="grid max-w-md justify-items-center gap-4">
        <p className="eyebrow">Something went wrong</p>
        <h1 className="display text-3xl sm:text-4xl">We hit a snag loading this page.</h1>
        <p className="text-muted-foreground">Please try again. If it keeps happening, come back in a few minutes.</p>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => retry()} className="btn btn-primary">
            Try again
          </button>
          <Link href="/" className="btn btn-ghost">
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
