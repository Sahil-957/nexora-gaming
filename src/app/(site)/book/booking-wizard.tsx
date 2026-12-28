"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Loader2,
  Minus,
  MonitorPlay,
  Plus,
  ShieldCheck,
  Tag,
  Users,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { displayPhone, formatMoney, titleCase } from "@/lib/format";
import { quote } from "@/lib/pricing";
import { durationLabel, formatDateStr, minutesLabel } from "@/lib/time";
import { createOnlineBooking, previewCoupon, sendBookingOtp } from "@/server/actions/booking";
import type { StationDto } from "@/server/services/site";
import type { DayAvailability } from "@/server/services/availability";

type Props = {
  stations: StationDto[];
  games: { id: string; title: string }[];
  dates: { date: string; closed: boolean }[];
  durations: number[];
  currency: string;
  requireOtp: boolean;
  customer: { name: string; phone: string; email: string } | null;
  initialStationId: string | null;
  initialGameId: string | null;
  /** A day, length and start time already chosen on the home page. */
  initialDate?: string | null;
  initialDuration?: number | null;
  initialSlot?: number | null;
  initialPlayers?: number | null;
};

const STEPS = ["Station", "Date & time", "Your details"] as const;

export function BookingWizard(props: Props) {
  const { stations, games, dates, durations, currency, requireOtp, customer } = props;
  const router = useRouter();
  const topRef = useRef<HTMLDivElement>(null);

  // Arriving with a start time already chosen goes straight to "Your details";
  // the availability check below sends the visitor back a step if it was taken meanwhile.
  const [step, setStep] = useState(props.initialStationId ? (props.initialSlot != null ? 2 : 1) : 0);
  const [stationId, setStationId] = useState<string | null>(props.initialStationId);
  const [date, setDate] = useState(() => props.initialDate ?? dates.find((d) => !d.closed)?.date ?? dates[0].date);
  const [duration, setDuration] = useState(props.initialDuration ?? durations[0]);
  const [players, setPlayers] = useState(props.initialPlayers ?? 1);
  const [slot, setSlot] = useState<number | null>(props.initialSlot ?? null);

  // The last availability response, tagged with the request it answers.
  const [slotsResult, setSlotsResult] = useState<{ key: string; data: DayAvailability | null; error: string | null } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [gameId, setGameId] = useState(props.initialGameId ?? "");
  const [notes, setNotes] = useState("");

  const [otp, setOtp] = useState("");
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [sendingOtp, startSendingOtp] = useTransition();

  const [couponInput, setCouponInput] = useState("");
  // A coupon preview is tied to the price inputs it was checked against.
  const [couponResult, setCoupon] = useState<{ code: string; discount: number; key: string } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, startCheckingCoupon] = useTransition();

  const [submitting, startSubmitting] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const slotRef = useRef(slot);
  useEffect(() => {
    slotRef.current = slot;
  }, [slot]);

  const station = stations.find((s) => s.id === stationId) ?? null;
  const priceKey = `${stationId}|${players}|${duration}`;
  const coupon = couponResult?.key === priceKey ? couponResult : null;
  const slotsKey = `${stationId}|${date}|${duration}|${reloadKey}`;
  const slotsCurrent = slotsResult?.key === slotsKey ? slotsResult : null;
  const loadingSlots = step >= 1 && stationId !== null && !slotsCurrent;
  const availability = slotsResult?.data ?? null;
  const availabilityError = slotsCurrent?.error ?? null;
  const price = useMemo(
    () => (station ? quote(station, players, duration) : null),
    [station, players, duration],
  );
  const total = price?.subtotal == null ? null : Math.max(0, price.subtotal - (coupon?.discount ?? 0));
  const stationGames = useMemo(() => {
    if (!station) return games;
    const assigned = games.filter((g) => station.gameIds.includes(g.id));
    return assigned.length ? assigned : games;
  }, [station, games]);

  // Live availability for the chosen station, day and duration.
  useEffect(() => {
    if (!stationId || step < 1) return;
    const controller = new AbortController();
    const key = `${stationId}|${date}|${duration}|${reloadKey}`;
    fetch(`/api/availability?stationId=${stationId}&date=${date}&duration=${duration}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load availability.");
        return (await res.json()) as DayAvailability;
      })
      .then((data) => {
        setSlotsResult({ key, data, error: null });
        const stillFree = (start: number | null) =>
          start !== null && data.open && data.slots.some((s) => s.startMinutes === start && s.available);
        setSlot((current) => (stillFree(current) ? current : null));
        // Never leave someone on the details step without a valid time.
        setStep((currentStep) => (currentStep === 2 && !stillFree(slotRef.current) ? 1 : currentStep));
      })
      .catch((err: unknown) => {
        if ((err as Error).name === "AbortError") return;
        setSlotsResult({ key, data: null, error: "Could not load availability. Check your connection and try again." });
      });
    return () => controller.abort();
  }, [stationId, date, duration, step, reloadKey]);

  function goTo(next: number) {
    setError(null);
    setStep(next);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function chooseStation(id: string) {
    const chosen = stations.find((s) => s.id === id);
    if (!chosen || chosen.status !== "AVAILABLE") return;
    setStationId(id);
    setPlayers((current) => Math.min(current, chosen.capacity));
    setSlot(null);
    goTo(1);
  }

  function requestOtp() {
    setFieldErrors((current) => ({ ...current, phone: "", otp: "" }));
    startSendingOtp(async () => {
      const result = await sendBookingOtp(phone);
      if (!result.ok) {
        setFieldErrors((current) => ({ ...current, phone: result.error }));
        return;
      }
      setOtpSentTo(phone);
      setDevCode(result.devCode);
      setOtp("");
      toast.success("Verification code sent.");
    });
  }

  function applyCoupon() {
    if (!station) return;
    setCouponError(null);
    startCheckingCoupon(async () => {
      const result = await previewCoupon({ stationId: station.id, players, durationMinutes: duration, couponCode: couponInput });
      if (result.ok) {
        setCoupon({ code: result.code, discount: result.discount, key: priceKey });
      } else {
        setCoupon(null);
        setCouponError(result.error);
      }
    });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!station || slot === null) return;
    setError(null);
    setFieldErrors({});
    startSubmitting(async () => {
      const result = await createOnlineBooking({
        stationId: station.id,
        date,
        startMinutes: slot,
        durationMinutes: duration,
        players,
        name,
        phone: customer ? customer.phone : phone,
        email,
        gameId: gameId || null,
        notes,
        otp,
        couponCode: coupon?.code ?? "",
      });
      if (result.ok) {
        router.push(`/booking/${result.reference}?new=1`);
        return;
      }
      setError(result.error);
      setFieldErrors(result.fieldErrors ?? {});
      if (/taken|no longer available|closing/i.test(result.error)) {
        setReloadKey((key) => key + 1);
        setSlot(null);
        setStep(1);
      }
    });
  }

  const guestNeedsOtp = !customer && requireOtp;
  const canContinueFromTime = slot !== null;

  return (
    <div ref={topRef} className="scroll-mt-24">
      {/* Stepper */}
      <ol className="mb-6 flex items-center gap-2 sm:gap-3" aria-label="Booking steps">
        {STEPS.map((label, index) => {
          const done = index < step;
          const current = index === step;
          const reachable = index < step || (index === 1 && stationId !== null);
          return (
            <li key={label} className="flex flex-1 items-center gap-2 sm:flex-none sm:gap-3">
              <button
                type="button"
                disabled={!reachable || current}
                onClick={() => goTo(index)}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "flex h-11 w-full items-center gap-2.5 rounded-full border px-3 text-sm transition sm:w-auto sm:px-4",
                  current && "border-volt/50 bg-volt/10 text-foreground",
                  done && "border-line text-foreground hover:border-white/25",
                  !current && !done && "border-line text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-full font-mono text-xs",
                    current ? "bg-volt text-paper" : done ? "bg-white/10 text-foreground" : "bg-white/5",
                  )}
                >
                  {done ? <Check className="size-3.5" aria-hidden /> : index + 1}
                </span>
                <span className={cn("truncate", !current && "hidden sm:inline")}>{label}</span>
              </button>
              {index < STEPS.length - 1 && <span className="hidden h-px w-6 bg-line sm:block" aria-hidden />}
            </li>
          );
        })}
      </ol>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0">
          {/* ── Step 1: station ── */}
          {step === 0 && (
            <section aria-labelledby="step-station">
              <h2 id="step-station" className="mb-4 text-xl font-semibold">
                Choose a station
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {stations.map((s) => {
                  const unavailable = s.status !== "AVAILABLE";
                  const selected = s.id === stationId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => chooseStation(s.id)}
                      disabled={unavailable}
                      aria-pressed={selected}
                      className={cn(
                        "group panel relative grid gap-4 p-5 text-left transition duration-200",
                        unavailable
                          ? "cursor-not-allowed opacity-60"
                          : "hover:-translate-y-0.5 hover:border-volt/50 hover:bg-surface-2",
                        selected && "border-volt/60 bg-volt/[0.07]",
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="grid size-11 place-items-center rounded-xl border border-line bg-white/5 text-volt">
                          <MonitorPlay className="size-5" aria-hidden />
                        </span>
                        {unavailable ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 text-xs text-warning">
                            <Wrench className="size-3" aria-hidden /> Under maintenance
                          </span>
                        ) : (
                          <span className="font-mono text-[0.65rem] tracking-widest text-muted-foreground uppercase">
                            {titleCase(s.type)}
                          </span>
                        )}
                      </div>
                      <div>
                        <p className="text-lg font-semibold">{s.name}</p>
                        {s.platforms.length > 0 && (
                          <p className="text-sm text-muted-foreground">{s.platforms.join(" · ")}</p>
                        )}
                      </div>
                      <div className="flex items-end justify-between gap-3 border-t border-line pt-4">
                        <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                          <Users className="size-4" aria-hidden />
                          Up to {s.capacity} {s.capacity === 1 ? "player" : "players"}
                        </span>
                        <span className="text-right">
                          {s.hourlyRate !== null ? (
                            <>
                              <span className="text-lg font-semibold">{formatMoney(s.hourlyRate, currency)}</span>
                              <span className="text-sm text-muted-foreground"> / hour</span>
                            </>
                          ) : (
                            <span className="text-sm text-muted-foreground">Price at venue</span>
                          )}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* ── Step 2: date, duration, players, slot ── */}
          {step === 1 && station && (
            <section aria-labelledby="step-time" className="grid gap-7">
              <h2 id="step-time" className="text-xl font-semibold">
                When are you playing?
              </h2>

              <div className="grid gap-2.5">
                <p className="text-sm font-medium text-muted-foreground">Date</p>
                <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-2 sm:mx-0 sm:px-0" role="radiogroup" aria-label="Date">
                  {dates.map((d, index) => {
                    const selected = d.date === date;
                    const [weekday, rest] = formatDateStr(d.date).split(", ");
                    return (
                      <button
                        key={d.date}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={d.closed}
                        onClick={() => setDate(d.date)}
                        className={cn(
                          "grid h-18 w-16 shrink-0 place-items-center rounded-xl border py-2 text-center transition",
                          selected ? "border-volt bg-volt text-paper" : "border-line bg-surface hover:border-white/25",
                          d.closed && "cursor-not-allowed opacity-40",
                        )}
                      >
                        <span className={cn("text-[0.7rem] uppercase", selected ? "text-paper/80" : "text-muted-foreground")}>
                          {index === 0 ? "Today" : weekday}
                        </span>
                        <span className="text-sm font-semibold">{d.closed ? "Closed" : rest}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                <div className="grid gap-2.5">
                  <p className="text-sm font-medium text-muted-foreground">Session length</p>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Session length">
                    {durations.map((d) => (
                      <button
                        key={d}
                        type="button"
                        role="radio"
                        aria-checked={d === duration}
                        onClick={() => setDuration(d)}
                        className={cn(
                          "h-10 rounded-full border px-4 text-sm transition",
                          d === duration ? "border-volt bg-volt/15 text-foreground" : "border-line hover:border-white/25",
                        )}
                      >
                        {durationLabel(d)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-2.5">
                  <p className="text-sm font-medium text-muted-foreground">Players</p>
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 items-center rounded-full border border-line">
                      <button
                        type="button"
                        onClick={() => setPlayers((p) => Math.max(1, p - 1))}
                        disabled={players <= 1}
                        aria-label="Fewer players"
                        className="grid size-11 place-items-center rounded-full text-muted-foreground hover:text-foreground disabled:opacity-40"
                      >
                        <Minus className="size-4" />
                      </button>
                      <span className="w-8 text-center font-semibold" aria-live="polite">
                        {players}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPlayers((p) => Math.min(station.capacity, p + 1))}
                        disabled={players >= station.capacity}
                        aria-label="More players"
                        className="grid size-11 place-items-center rounded-full text-muted-foreground hover:text-foreground disabled:opacity-40"
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Max {station.capacity}
                      {station.extraPlayerRate !== null && station.capacity > station.includedPlayers && (
                        <>
                          {" "}
                          · {station.includedPlayers} included, then {formatMoney(station.extraPlayerRate, currency)}/hour each
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-2.5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-muted-foreground">
                    Start time · {formatDateStr(date)}
                  </p>
                  {loadingSlots && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Loading times" />}
                </div>

                {availabilityError ? (
                  <div className="panel grid justify-items-start gap-3 p-5 text-sm">
                    <p className="text-destructive">{availabilityError}</p>
                    <button type="button" className="btn btn-ghost h-9 px-4" onClick={() => setReloadKey((k) => k + 1)}>
                      Try again
                    </button>
                  </div>
                ) : !availability ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5" aria-hidden>
                    {Array.from({ length: 10 }, (_, i) => (
                      <div key={i} className="h-11 animate-pulse rounded-lg bg-white/5" />
                    ))}
                  </div>
                ) : !availability.open ? (
                  <p className="panel p-5 text-sm text-muted-foreground">{availability.reason}</p>
                ) : availability.slots.length === 0 ? (
                  <p className="panel p-5 text-sm text-muted-foreground">
                    A {durationLabel(duration)} session does not fit in this day&apos;s opening hours. Try a shorter session.
                  </p>
                ) : !availability.slots.some((s) => s.available) ? (
                  <p className="panel p-5 text-sm text-muted-foreground">
                    {station.name} is fully booked on this day for a {durationLabel(duration)} session. Try another
                    day, a shorter session or a different station.
                  </p>
                ) : (
                  <>
                    <div
                      className={cn("grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5", loadingSlots && "opacity-60")}
                      role="radiogroup"
                      aria-label="Start time"
                    >
                      {availability.slots.map((s) => (
                        <button
                          key={s.startMinutes}
                          type="button"
                          role="radio"
                          aria-checked={slot === s.startMinutes}
                          disabled={!s.available}
                          onClick={() => setSlot(s.startMinutes)}
                          className={cn(
                            "h-11 rounded-lg border text-sm tabular-nums transition",
                            slot === s.startMinutes
                              ? "border-volt bg-volt font-medium text-paper"
                              : s.available
                                ? "border-line bg-surface hover:border-volt/50"
                                : "cursor-not-allowed border-transparent bg-white/[0.02] text-muted-foreground/40 line-through",
                          )}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">Struck-through times are already booked or have passed.</p>
                  </>
                )}
              </div>

              <div className="flex items-center justify-between gap-3">
                <button type="button" className="btn btn-ghost" onClick={() => goTo(0)}>
                  <ArrowLeft className="size-4" aria-hidden /> Station
                </button>
                <button type="button" className="btn btn-primary" disabled={!canContinueFromTime} onClick={() => goTo(2)}>
                  Continue <ArrowRight className="size-4" aria-hidden />
                </button>
              </div>
            </section>
          )}

          {/* ── Step 3: details ── */}
          {step === 2 && station && slot !== null && (
            <form onSubmit={submit} noValidate className="grid gap-6" aria-labelledby="step-details">
              <h2 id="step-details" className="text-xl font-semibold">
                Your details
              </h2>

              <div className="panel grid gap-5 p-5 sm:p-6">
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField label="Full name" name="name" error={fieldErrors.name}>
                    <input
                      id="name"
                      className="field-input"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                      required
                      aria-invalid={Boolean(fieldErrors.name)}
                    />
                  </FormField>

                  {customer ? (
                    <FormField label="Mobile number" name="phone-locked" hint="From your account.">
                      <div className="field-input flex items-center gap-2 text-muted-foreground">
                        <ShieldCheck className="size-4 text-success" aria-hidden />
                        {displayPhone(customer.phone)}
                      </div>
                    </FormField>
                  ) : (
                    <FormField
                      label="Mobile number"
                      name="phone"
                      error={fieldErrors.phone}
                      hint={guestNeedsOtp ? "We will text a code to confirm it is you." : "Used only for this booking."}
                    >
                      <div className="flex gap-2">
                        <input
                          id="phone"
                          className="field-input"
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value);
                            if (otpSentTo) {
                              setOtpSentTo(null);
                              setDevCode(null);
                              setOtp("");
                            }
                          }}
                          inputMode="tel"
                          autoComplete="tel"
                          placeholder="98765 43210"
                          required
                          aria-invalid={Boolean(fieldErrors.phone)}
                        />
                        {guestNeedsOtp && (
                          <button
                            type="button"
                            onClick={requestOtp}
                            disabled={sendingOtp || phone.replace(/\D/g, "").length < 10}
                            className="btn btn-ghost h-11 shrink-0 px-4"
                          >
                            {sendingOtp && <Loader2 className="size-4 animate-spin" aria-hidden />}
                            {otpSentTo ? "Resend" : "Send code"}
                          </button>
                        )}
                      </div>
                    </FormField>
                  )}
                </div>

                {guestNeedsOtp && otpSentTo && (
                  <div className="grid gap-3 rounded-xl border border-volt/25 bg-volt/[0.06] p-4">
                    <FormField label="Verification code" name="otp" error={fieldErrors.otp}>
                      <input
                        id="otp"
                        className="field-input max-w-48 font-mono tracking-[0.4em]"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        placeholder="••••••"
                        aria-invalid={Boolean(fieldErrors.otp)}
                      />
                    </FormField>
                    {devCode && (
                      <p className="text-xs text-warning">
                        Development mode: SMS is not connected yet, so your code is shown here —{" "}
                        <button type="button" className="font-mono font-semibold underline" onClick={() => setOtp(devCode)}>
                          {devCode}
                        </button>
                      </p>
                    )}
                  </div>
                )}

                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField label="Email (optional)" name="email" error={fieldErrors.email}>
                    <input
                      id="email"
                      type="email"
                      className="field-input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      aria-invalid={Boolean(fieldErrors.email)}
                    />
                  </FormField>
                  {stationGames.length > 0 && (
                    <FormField label="Game you want to play (optional)" name="gameId">
                      <select id="gameId" className="field-input" value={gameId} onChange={(e) => setGameId(e.target.value)}>
                        <option value="">Decide at the venue</option>
                        {stationGames.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.title}
                          </option>
                        ))}
                      </select>
                    </FormField>
                  )}
                </div>

                <FormField label="Anything we should know? (optional)" name="notes" error={fieldErrors.notes}>
                  <textarea
                    id="notes"
                    className="field-input"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={300}
                    rows={3}
                  />
                </FormField>

                {price?.subtotal != null && (
                  <div className="grid gap-1.5">
                    <label htmlFor="coupon" className="text-sm font-medium text-foreground/90">
                      Coupon code (optional)
                    </label>
                    {coupon ? (
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-success/30 bg-success/10 px-3 py-2.5 text-sm">
                        <span className="inline-flex items-center gap-2 text-success">
                          <Tag className="size-4" aria-hidden />
                          {coupon.code} applied — you save {formatMoney(coupon.discount, currency)}
                        </span>
                        <button
                          type="button"
                          className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                          onClick={() => {
                            setCoupon(null);
                            setCouponInput("");
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          id="coupon"
                          className="field-input max-w-56 uppercase"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value)}
                          autoCapitalize="characters"
                          aria-invalid={Boolean(couponError)}
                        />
                        <button
                          type="button"
                          className="btn btn-ghost h-11 px-4"
                          onClick={applyCoupon}
                          disabled={checkingCoupon || !couponInput.trim()}
                        >
                          {checkingCoupon && <Loader2 className="size-4 animate-spin" aria-hidden />}
                          Apply
                        </button>
                      </div>
                    )}
                    {couponError && (
                      <p className="text-xs text-destructive" role="alert">
                        {couponError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {error && (
                <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between gap-3">
                <button type="button" className="btn btn-ghost" onClick={() => goTo(1)}>
                  <ArrowLeft className="size-4" aria-hidden /> Time
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting || (guestNeedsOtp && otp.length !== 6)}
                >
                  {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
                  {submitting ? "Confirming…" : "Confirm booking"}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                Payment is taken at the venue. Online payment is not available yet.
              </p>
            </form>
          )}
        </div>

        {/* ── Summary ── */}
        <aside className="panel-raised p-5 sm:p-6 lg:sticky lg:top-24" aria-label="Booking summary">
          <p className="eyebrow mb-4">Your session</p>
          {!station ? (
            <p className="text-sm text-muted-foreground">Choose a station to see your session summary and price.</p>
          ) : (
            <dl className="grid gap-3 text-sm">
              <SummaryRow icon={<MonitorPlay />} label="Station" value={station.name} />
              <SummaryRow
                icon={<Clock />}
                label="When"
                value={
                  slot !== null
                    ? `${formatDateStr(date)} · ${minutesLabel(slot)} – ${minutesLabel(slot + duration)}`
                    : step >= 1
                      ? "Pick a start time"
                      : "—"
                }
              />
              <SummaryRow icon={<Clock />} label="Length" value={durationLabel(duration)} />
              <SummaryRow icon={<Users />} label="Players" value={String(players)} />

              <div className="mt-2 grid gap-2 border-t border-line pt-4">
                {price?.subtotal == null ? (
                  <p className="text-muted-foreground">
                    The price for this station is confirmed at the venue.
                  </p>
                ) : (
                  <>
                    <PriceRow
                      label={`${formatMoney(station.hourlyRate, currency)} × ${durationLabel(duration)}`}
                      value={formatMoney(price.base, currency)}
                    />
                    {price.extraPlayersCharge > 0 && (
                      <PriceRow
                        label={`${price.extraPlayers} extra ${price.extraPlayers === 1 ? "player" : "players"}`}
                        value={formatMoney(price.extraPlayersCharge, currency)}
                      />
                    )}
                    {coupon && <PriceRow label={`Coupon ${coupon.code}`} value={`− ${formatMoney(coupon.discount, currency)}`} tone="success" />}
                    <div className="mt-1 flex items-baseline justify-between border-t border-line pt-3">
                      <dt className="font-medium">Total</dt>
                      <dd className="font-heading text-2xl font-semibold">{formatMoney(total, currency)}</dd>
                    </div>
                    <p className="text-xs text-muted-foreground">Pay at the venue.</p>
                  </>
                )}
              </div>
            </dl>
          )}
        </aside>
      </div>
    </div>
  );
}

function FormField({
  label,
  name,
  error,
  hint,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={name} className="text-sm font-medium text-foreground/90">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function SummaryRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 text-muted-foreground [&_svg]:size-4" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="font-medium">{value}</dd>
      </div>
    </div>
  );
}

function PriceRow({ label, value, tone }: { label: string; value: string; tone?: "success" }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", tone === "success" && "text-success")}>
      <dt className={cn(tone !== "success" && "text-muted-foreground")}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
