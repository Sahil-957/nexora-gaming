import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Native checkbox with a label and optional hint. Submits "on" when ticked. */
export function Check({
  name,
  label,
  hint,
  defaultChecked,
  value,
  className,
}: {
  name: string;
  label: React.ReactNode;
  hint?: string;
  defaultChecked?: boolean;
  value?: string;
  className?: string;
}) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3 text-sm", className)}>
      <input
        type="checkbox"
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        className="mt-0.5 size-4 shrink-0 cursor-pointer rounded accent-[var(--volt)]"
      />
      <span className="grid gap-0.5">
        <span className="text-foreground/90">{label}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

/** A collapsible row: summary line that opens an inline editor. No JavaScript needed. */
export function Disclosure({
  summary,
  children,
  className,
  defaultOpen,
}: {
  summary: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  defaultOpen?: boolean;
}) {
  return (
    <details open={defaultOpen} className={cn("group rounded-xl border border-line bg-white/[0.02]", className)}>
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">{summary}</div>
        <ChevronDown
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}

/** Wrapper that lets a wide table scroll sideways on small screens. */
export function TableScroll({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("-mx-5 overflow-x-auto sm:-mx-6", className)}>
      <div className="min-w-full px-5 align-middle sm:px-6">{children}</div>
    </div>
  );
}

export const th = "px-3 py-2.5 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase whitespace-nowrap first:pl-0 last:pr-0";
export const td = "px-3 py-3 align-middle text-sm first:pl-0 last:pr-0";
