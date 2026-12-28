"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, Palette, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { THEMES, THEME_STORAGE_KEY } from "@/lib/themes";

export function ThemePicker() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);

  // The attribute is set by the inline script, so it is only known in the browser.
  useEffect(() => {
    const read = () => setCurrent(document.documentElement.getAttribute("data-theme") ?? "arcade");
    const frame = requestAnimationFrame(read);
    return () => cancelAnimationFrame(frame);
  }, []);

  function choose(key: string) {
    document.documentElement.setAttribute("data-theme", key);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, key);
    } catch {
      // Private mode: the theme still applies until the page is reloaded.
    }
    setCurrent(key);
  }

  // The Race Ticket concept has its own fixed look, so the switcher does nothing there.
  if (pathname.startsWith("/concepts/ticket")) return null;

  return (
    <div className="fixed right-3 bottom-24 z-[60] sm:bottom-3 print:hidden">
      {open ? (
        <div
          role="dialog"
          aria-label="Theme preview"
          className="w-64 rounded-2xl border-2 border-drop bg-paper p-3 text-drop shadow-[0_5px_0_0_var(--drop)]"
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="pixel-label text-[0.6rem]">Theme preview</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close theme preview"
              className="grid size-7 place-items-center rounded-lg hover:bg-surface-2"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
            {THEMES.map((theme) => {
              const active = theme.key === current;
              return (
                <li key={theme.key}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => choose(theme.key)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl border-2 px-2.5 py-2 text-left transition-colors",
                      active ? "border-drop bg-surface-2" : "border-transparent hover:bg-surface-2",
                    )}
                  >
                    <span className="flex shrink-0 overflow-hidden rounded-md border-2 border-drop" aria-hidden>
                      {theme.swatches.map((colour) => (
                        <span key={colour} className="h-7 w-3" style={{ background: colour }} />
                      ))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{theme.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{theme.note}</span>
                    </span>
                    {active && <Check className="size-4 shrink-0" strokeWidth={3} aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[0.7rem] leading-snug text-muted-foreground">
            Only you see this choice. Tell us the one you like and it becomes the site theme.
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-10 items-center gap-2 rounded-full border-2 border-drop bg-paper px-3.5 text-sm font-semibold text-drop shadow-[0_4px_0_0_var(--drop)]"
        >
          <Palette className="size-4" aria-hidden />
          Themes
        </button>
      )}
    </div>
  );
}
