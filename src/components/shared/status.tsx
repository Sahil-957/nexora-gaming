import { cn } from "@/lib/utils";
import { titleCase } from "@/lib/format";

const TONES = {
  neutral: "border-line bg-white/5 text-muted-foreground",
  volt: "border-volt/30 bg-volt/10 text-volt",
  signal: "border-signal/30 bg-signal/10 text-signal",
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  danger: "border-destructive/30 bg-destructive/10 text-destructive",
} as const;

export type Tone = keyof typeof TONES;

const STATUS_TONES: Record<string, Tone> = {
  // bookings
  PENDING: "warning",
  CONFIRMED: "volt",
  CHECKED_IN: "signal",
  IN_PROGRESS: "success",
  COMPLETED: "neutral",
  CANCELLED: "danger",
  NO_SHOW: "danger",
  // stations
  AVAILABLE: "success",
  OCCUPIED: "signal",
  MAINTENANCE: "warning",
  DISABLED: "neutral",
  // payments
  PAID: "success",
  FAILED: "danger",
  REFUNDED: "neutral",
  // maintenance
  OPEN: "warning",
  RESOLVED: "success",
  // severity
  LOW: "neutral",
  MEDIUM: "warning",
  HIGH: "danger",
  // contact
  NEW: "volt",
  HANDLED: "neutral",
};

const STATUS_LABELS: Record<string, string> = {
  IN_PROGRESS: "In session",
  CHECKED_IN: "Checked in",
  NO_SHOW: "No-show",
};

export function Pill({
  tone = "neutral",
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusPill({ status, className }: { status: string; className?: string }) {
  return (
    <Pill tone={STATUS_TONES[status] ?? "neutral"} className={className}>
      {status === "IN_PROGRESS" && (
        <span className="size-1.5 animate-pulse-soft rounded-full bg-current" aria-hidden />
      )}
      {STATUS_LABELS[status] ?? titleCase(status)}
    </Pill>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line px-6 py-14 text-center",
        className,
      )}
    >
      {icon && (
        <div className="grid size-12 place-items-center rounded-full border border-line bg-white/5 text-muted-foreground [&_svg]:size-5">
          {icon}
        </div>
      )}
      <div className="grid gap-1">
        <p className="font-medium">{title}</p>
        {description && <p className="mx-auto max-w-md text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}
