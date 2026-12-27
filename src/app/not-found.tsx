import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/site/brand";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-5 py-16">
      <div aria-hidden className="bg-grid mask-fade-b pointer-events-none absolute inset-0" />
      <div
        aria-hidden
        className="pointer-events-none absolute top-[-15%] left-1/2 size-[38rem] max-w-[140%] -translate-x-1/2 rounded-full bg-volt/20 blur-[120px]"
      />
      <div className="relative grid max-w-lg justify-items-center gap-6 text-center">
        <Wordmark />
        <p className="display mt-6 text-[7rem] leading-none text-white/10 sm:text-[10rem]" aria-hidden>
          404
        </p>
        <h1 className="display -mt-4 text-3xl sm:text-4xl">Game over — page not found.</h1>
        <p className="text-muted-foreground">
          The page you are looking for has moved or never existed. Pick a new route below.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn btn-primary">
            Back to home
          </Link>
          <Link href="/book" className="btn btn-ghost">
            Book a session
          </Link>
        </div>
      </div>
    </main>
  );
}
