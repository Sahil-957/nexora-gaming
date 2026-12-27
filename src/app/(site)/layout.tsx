import { Suspense } from "react";
import { cacheLife } from "next/cache";
import { MotionProvider } from "@/components/site/motion";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { getSite } from "@/server/services/site";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-full focus:bg-volt focus:px-4 focus:py-2 focus:text-sm focus:text-paper"
      >
        Skip to content
      </a>
      <Announcement />
      {/* The header highlights the current page, which is only known per request on dynamic routes. */}
      <Suspense fallback={<div className="sticky top-0 z-50 h-16 border-b border-line bg-ink/80 backdrop-blur" aria-hidden />}>
        <SiteHeader />
      </Suspense>
      <main id="main" className="flex flex-1 flex-col">
        <MotionProvider>{children}</MotionProvider>
      </main>
      <SiteFooter />
    </>
  );
}

/** Owner-configured notice (Admin → Settings). Hidden when empty. */
async function Announcement() {
  "use cache";
  cacheLife("hours");
  const { settings } = await getSite();
  if (!settings.announcement) return null;
  return (
    <div role="status" className="border-b border-line bg-volt/15 px-5 py-2 text-center text-sm text-foreground/90">
      {settings.announcement}
    </div>
  );
}
