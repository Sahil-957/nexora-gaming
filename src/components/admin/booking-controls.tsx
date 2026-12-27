"use client";

import { useActionState, useState } from "react";
import { cn } from "@/lib/utils";
import type { ActionState } from "@/lib/action-state";
import type { PermissionKey } from "@/lib/auth/permissions";
import { Field, FormMessage, SubmitButton, withToast } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import {
  cancelBookingAction,
  checkInAction,
  confirmBookingAction,
  createWalkInAction,
  declineCancellationAction,
  endSessionAction,
  extendSessionAction,
  noShowAction,
  recordPaymentAction,
  reportProblemAction,
  rescheduleAction,
  startSessionAction,
} from "@/server/actions/bookings-admin";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;
type ButtonVariant = React.ComponentProps<typeof Button>["variant"];

/** One-click action: a tiny form with hidden fields, a pending state and a toast. */
export function ActionButton({
  action,
  fields,
  children,
  variant = "outline",
  confirm,
  className,
}: {
  action: Action;
  fields: Record<string, string>;
  children: React.ReactNode;
  variant?: ButtonVariant;
  confirm?: string;
  className?: string;
}) {
  const [, formAction] = useActionState(withToast(action), null);
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <SubmitButton variant={variant} size="lg" className={className}>
        {children}
      </SubmitButton>
    </form>
  );
}

export type ControlBooking = {
  id: string;
  status: string;
  balance: number | null;
  cancellationRequested: boolean;
};

/** The right set of quick actions for a booking's status and the viewer's permissions. */
export function BookingQuickActions({
  booking,
  permissions,
  compact = false,
}: {
  booking: ControlBooking;
  permissions: PermissionKey[];
  compact?: boolean;
}) {
  const can = (permission: PermissionKey) => permissions.includes(permission);
  const fields = { bookingId: booking.id };
  const { status } = booking;
  const [extendOpen, setExtendOpen] = useState(false);

  const buttons: React.ReactNode[] = [];

  if (status === "PENDING" && can("bookings.manage")) {
    buttons.push(
      <ActionButton key="confirm" action={confirmBookingAction} fields={fields} variant="default">
        Confirm
      </ActionButton>,
    );
  }
  if ((status === "PENDING" || status === "CONFIRMED") && can("sessions.manage")) {
    buttons.push(
      <ActionButton key="checkin" action={checkInAction} fields={fields} variant={status === "CONFIRMED" ? "default" : "outline"}>
        Check in
      </ActionButton>,
    );
  }
  if (["PENDING", "CONFIRMED", "CHECKED_IN"].includes(status) && can("sessions.manage")) {
    buttons.push(
      <ActionButton key="start" action={startSessionAction} fields={fields} variant={status === "CHECKED_IN" ? "default" : "outline"}>
        Start session
      </ActionButton>,
    );
  }
  if (status === "IN_PROGRESS" && can("sessions.manage")) {
    buttons.push(
      <ActionButton key="end" action={endSessionAction} fields={fields} variant="default" confirm="End this session now?">
        End session
      </ActionButton>,
    );
  }
  if (["CONFIRMED", "CHECKED_IN", "IN_PROGRESS"].includes(status) && can("sessions.manage")) {
    buttons.push(
      <Button key="extend" type="button" variant="outline" size="lg" onClick={() => setExtendOpen((v) => !v)} aria-expanded={extendOpen}>
        Extend
      </Button>,
    );
  }
  if (!compact && (status === "PENDING" || status === "CONFIRMED") && can("bookings.manage")) {
    buttons.push(
      <ActionButton key="noshow" action={noShowAction} fields={fields} variant="ghost" confirm="Mark this booking as a no-show? The slot will be released.">
        No-show
      </ActionButton>,
    );
  }
  if (!compact && booking.cancellationRequested && can("bookings.manage")) {
    buttons.push(
      <ActionButton key="decline" action={declineCancellationAction} fields={fields} variant="ghost">
        Decline cancellation
      </ActionButton>,
    );
  }

  if (buttons.length === 0) return compact ? null : <p className="text-sm text-muted-foreground">No actions available for this booking.</p>;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">{buttons}</div>
      {extendOpen && <ExtendForm bookingId={booking.id} onDone={() => setExtendOpen(false)} />}
    </div>
  );
}

function ExtendForm({ bookingId, onDone }: { bookingId: string; onDone: () => void }) {
  const [, action] = useActionState(async (prev: ActionState, formData: FormData) => {
    const result = await withToast(extendSessionAction)(prev, formData);
    if (result?.ok) onDone();
    return result;
  }, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white/[0.02] p-3">
      <input type="hidden" name="bookingId" value={bookingId} />
      <label htmlFor={`extend-${bookingId}`} className="text-sm text-muted-foreground">
        Add
      </label>
      <select id={`extend-${bookingId}`} name="minutes" defaultValue="30" className="field-input h-9 w-32">
        <option value="15">15 minutes</option>
        <option value="30">30 minutes</option>
        <option value="60">1 hour</option>
        <option value="90">1.5 hours</option>
        <option value="120">2 hours</option>
      </select>
      <SubmitButton size="lg">Extend</SubmitButton>
    </form>
  );
}

export function CancelBookingForm({ bookingId }: { bookingId: string }) {
  const [, action] = useActionState(withToast(cancelBookingAction), null);
  return (
    <form
      action={action}
      className="grid gap-3"
      onSubmit={(event) => {
        if (!window.confirm("Cancel this booking? The slot will be released.")) event.preventDefault();
      }}
    >
      <input type="hidden" name="bookingId" value={bookingId} />
      <Field label="Reason (shown to the customer)" name="reason">
        <input id="reason" name="reason" maxLength={300} className="field-input" placeholder="Optional" />
      </Field>
      <SubmitButton variant="destructive" className="w-fit">
        Cancel booking
      </SubmitButton>
    </form>
  );
}

export function PaymentForm({ bookingId, suggested }: { bookingId: string; suggested: number | null }) {
  const [state, action] = useActionState(withToast(recordPaymentAction), null);
  return (
    <form action={action} className="grid gap-3" key={state?.ok ? "done" : "form"}>
      <input type="hidden" name="bookingId" value={bookingId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Amount (₹)" name={`amount-${bookingId}`} errors={state?.fieldErrors?.amount}>
          <input
            id={`amount-${bookingId}`}
            name="amount"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            defaultValue={suggested && suggested > 0 ? suggested : ""}
            required
            className="field-input"
          />
        </Field>
        <Field label="Method" name={`method-${bookingId}`} errors={state?.fieldErrors?.method}>
          <select id={`method-${bookingId}`} name="method" defaultValue="CASH" className="field-input">
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="CARD">Card</option>
            <option value="OTHER">Other</option>
          </select>
        </Field>
      </div>
      <Field label="Note" name={`note-${bookingId}`}>
        <input id={`note-${bookingId}`} name="note" maxLength={200} className="field-input" placeholder="Optional" />
      </Field>
      <SubmitButton className="w-fit">Record payment</SubmitButton>
    </form>
  );
}

export function RescheduleForm({
  bookingId,
  stations,
  current,
}: {
  bookingId: string;
  stations: { id: string; name: string }[];
  current: { stationId: string; date: string; time: string; durationMinutes: number };
}) {
  const [state, action] = useActionState(withToast(rescheduleAction), null);
  const errors = state?.fieldErrors;
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="bookingId" value={bookingId} />
      <Field label="Station" name="stationId" errors={errors?.stationId}>
        <select id="stationId" name="stationId" defaultValue={current.stationId} className="field-input">
          {stations.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Date" name="date" errors={errors?.date}>
          <input id="date" name="date" type="date" defaultValue={current.date} required className="field-input" />
        </Field>
        <Field label="Start" name="time" errors={errors?.time}>
          <input id="time" name="time" type="time" defaultValue={current.time} required className="field-input" />
        </Field>
        <Field label="Minutes" name="durationMinutes" errors={errors?.durationMinutes}>
          <input
            id="durationMinutes"
            name="durationMinutes"
            type="number"
            min={15}
            step={15}
            defaultValue={current.durationMinutes}
            required
            className="field-input"
          />
        </Field>
      </div>
      <SubmitButton variant="outline" className="w-fit">
        Reschedule
      </SubmitButton>
    </form>
  );
}

export function WalkInForm({
  stations,
  games,
  returnTo,
  today,
  className,
}: {
  stations: { id: string; name: string; capacity: number; occupied: boolean; status: string }[];
  games: { id: string; title: string }[];
  returnTo: "admin" | "staff";
  today: string;
  className?: string;
}) {
  const [state, action] = useActionState(withToast(createWalkInAction, { errors: false }), null);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [stationId, setStationId] = useState(stations.find((s) => !s.occupied && s.status === "AVAILABLE")?.id ?? "");
  const errors = state?.fieldErrors;
  const station = stations.find((s) => s.id === stationId);

  return (
    <form action={action} className={cn("grid gap-4", className)} key={state?.ok ? state.message : "form"} noValidate>
      <input type="hidden" name="returnTo" value={returnTo} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Station" name="stationId" errors={errors?.stationId}>
          <select id="stationId" name="stationId" value={stationId} onChange={(e) => setStationId(e.target.value)} required className="field-input">
            <option value="" disabled>
              Choose a station
            </option>
            {stations.map((s) => (
              <option key={s.id} value={s.id} disabled={s.status !== "AVAILABLE"}>
                {s.name}
                {s.status !== "AVAILABLE" ? " (maintenance)" : s.occupied ? " (in session)" : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Players" name="players" errors={errors?.players} hint={station ? `Up to ${station.capacity}` : undefined}>
          <input id="players" name="players" type="number" min={1} max={station?.capacity ?? 20} defaultValue={1} required className="field-input" />
        </Field>
        <Field label="Customer name" name="customerName" errors={errors?.customerName}>
          <input id="customerName" name="customerName" required autoComplete="off" className="field-input" />
        </Field>
        <Field label="Mobile number (optional)" name="customerPhone" errors={errors?.customerPhone}>
          <input id="customerPhone" name="customerPhone" inputMode="tel" autoComplete="off" className="field-input" />
        </Field>
        <Field label="Session length" name="durationMinutes" errors={errors?.durationMinutes}>
          <select id="durationMinutes" name="durationMinutes" defaultValue="60" className="field-input">
            {[30, 60, 90, 120, 150, 180, 240, 300].map((m) => (
              <option key={m} value={m}>
                {m < 60 ? `${m} minutes` : `${m / 60} ${m === 60 ? "hour" : "hours"}`}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Game (optional)" name="gameId">
          <select id="gameId" name="gameId" defaultValue="" className="field-input">
            <option value="">Not specified</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-medium">Start</legend>
        <div className="flex flex-wrap gap-2">
          {(["now", "later"] as const).map((value) => (
            <label
              key={value}
              className={cn(
                "flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm transition",
                when === value ? "border-volt bg-volt/15" : "border-line hover:border-white/25",
              )}
            >
              <input type="radio" name="when" value={value} checked={when === value} onChange={() => setWhen(value)} className="sr-only" />
              {value === "now" ? "Start now" : "Schedule for later"}
            </label>
          ))}
        </div>
        {when === "later" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date" name="date" errors={errors?.date}>
              <input id="date" name="date" type="date" defaultValue={today} min={today} className="field-input" />
            </Field>
            <Field label="Time" name="time" errors={errors?.time}>
              <input id="time" name="time" type="time" className="field-input" />
            </Field>
          </div>
        )}
      </fieldset>

      <Field label="Notes (optional)" name="notes" errors={errors?.notes}>
        <input id="notes" name="notes" maxLength={300} className="field-input" />
      </Field>

      {state && !state.ok && <FormMessage state={state} />}
      <SubmitButton className="w-fit" pendingLabel="Saving…">
        {when === "now" ? "Register and start session" : "Create booking"}
      </SubmitButton>
    </form>
  );
}

export function ReportProblemForm({ stations }: { stations: { id: string; name: string }[] }) {
  const [state, action] = useActionState(withToast(reportProblemAction, { errors: false }), null);
  const errors = state?.fieldErrors;
  return (
    <form action={action} className="grid gap-4" key={state?.ok ? "done" : "form"} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Station" name="problem-station" errors={errors?.stationId}>
          <select id="problem-station" name="stationId" defaultValue="" required className="field-input">
            <option value="" disabled>
              Choose a station
            </option>
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Severity" name="severity" errors={errors?.severity}>
          <select id="severity" name="severity" defaultValue="MEDIUM" className="field-input">
            <option value="LOW">Low — still playable</option>
            <option value="MEDIUM">Medium — affects play</option>
            <option value="HIGH">High — cannot be used</option>
          </select>
        </Field>
      </div>
      <Field label="What is wrong?" name="title" errors={errors?.title}>
        <input id="title" name="title" maxLength={120} required className="field-input" placeholder="Controller 2 left stick drifting" />
      </Field>
      <Field label="Details (optional)" name="description" errors={errors?.description}>
        <textarea id="description" name="description" maxLength={1000} rows={3} className="field-input" />
      </Field>
      {state && !state.ok && <FormMessage state={state} />}
      <SubmitButton variant="outline" className="w-fit">
        Report problem
      </SubmitButton>
    </form>
  );
}
