import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { ActionButton, ActionForm, FormField, Submit } from "@/components/admin/action-form";
import { Check, Disclosure } from "@/components/admin/controls";
import { PageHeader, Section } from "@/components/admin/page-header";
import { Pill } from "@/components/shared/status";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import { durationLabel, formatDateStr, localParts } from "@/lib/time";
import {
  deleteCoupon,
  deletePricingItem,
  saveCoupon,
  savePricingItem,
  toggleCoupon,
  togglePricingItem,
} from "@/server/actions/admin/pricing";

export const metadata: Metadata = { title: "Pricing & offers" };
export const instant = false;

const GROUPS = [
  {
    kind: "PACKAGE",
    title: "Session packages",
    description: "Bundles such as “3 hours for a fixed price”.",
    add: "Add package",
  },
  {
    kind: "OFFER",
    title: "Special offers",
    description: "Promotions such as weekday or student deals.",
    add: "Add offer",
  },
  {
    kind: "MEMBERSHIP",
    title: "Memberships",
    description: "Shown on the pricing page only when memberships are switched on in Settings.",
    add: "Add membership",
  },
] as const;

type ItemValues = {
  id: string;
  name: string;
  description: string | null;
  price: number | null;
  durationMinutes: number | null;
  badge: string | null;
  isActive: boolean;
  sortOrder: number;
};

function ItemForm({ kind, item, currency }: { kind: string; item?: ItemValues; currency: string }) {
  const key = item?.id ?? `new-${kind}`;
  return (
    <ActionForm action={savePricingItem} resetOnSuccess={!item} closeOnSuccess className="grid gap-4">
      {item && <input type="hidden" name="id" value={item.id} />}
      <input type="hidden" name="kind" value={kind} />
      <FormField label="Name" name="name" id={`name-${key}`}>
        <input id={`name-${key}`} name="name" defaultValue={item?.name} maxLength={80} className="field-input" />
      </FormField>
      <FormField label="Description (optional)" name="description" id={`description-${key}`}>
        <textarea id={`description-${key}`} name="description" defaultValue={item?.description ?? ""} maxLength={400} className="field-input min-h-16" />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={`Price (${currency})`} name="price" id={`price-${key}`} hint="Leave empty to show “Ask at the venue”.">
          <input id={`price-${key}`} name="price" inputMode="decimal" defaultValue={item?.price ?? ""} placeholder="Not set" className="field-input" />
        </FormField>
        <FormField label="Duration in minutes (optional)" name="durationMinutes" id={`duration-${key}`} hint="e.g. 180 for a 3-hour package.">
          <input id={`duration-${key}`} name="durationMinutes" inputMode="numeric" defaultValue={item?.durationMinutes ?? ""} className="field-input" />
        </FormField>
        <FormField label="Badge (optional)" name="badge" id={`badge-${key}`} hint="A short label such as “Popular”.">
          <input id={`badge-${key}`} name="badge" defaultValue={item?.badge ?? ""} maxLength={30} className="field-input" />
        </FormField>
        <FormField label="Display order" name="sortOrder" id={`sort-${key}`}>
          <input id={`sort-${key}`} name="sortOrder" type="number" min={0} max={9999} defaultValue={item?.sortOrder ?? 0} className="field-input" />
        </FormField>
      </div>
      <Check name="isActive" defaultChecked={item?.isActive ?? true} label="Show on the pricing page" />
      <div>
        <Submit variant={item ? "default" : "secondary"} size="default">
          {item ? "Save" : "Add"}
        </Submit>
      </div>
    </ActionForm>
  );
}

type CouponValues = {
  id: string;
  code: string;
  description: string | null;
  type: "PERCENT" | "FIXED";
  value: number;
  maxDiscount: number | null;
  minAmount: number | null;
  startsOn: string;
  endsOn: string;
  usageLimit: number | null;
  isActive: boolean;
};

function CouponForm({ coupon, currency }: { coupon?: CouponValues; currency: string }) {
  const key = coupon?.id ?? "new-coupon";
  return (
    <ActionForm action={saveCoupon} resetOnSuccess={!coupon} closeOnSuccess className="grid gap-4">
      {coupon && <input type="hidden" name="id" value={coupon.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Code" name="code" id={`code-${key}`} hint="Letters and digits only, e.g. WELCOME10.">
          <input id={`code-${key}`} name="code" defaultValue={coupon?.code} maxLength={20} autoCapitalize="characters" className="field-input uppercase" />
        </FormField>
        <FormField label="Type" name="type" id={`type-${key}`}>
          <select id={`type-${key}`} name="type" defaultValue={coupon?.type ?? "PERCENT"} className="field-input">
            <option value="PERCENT">Percentage off</option>
            <option value="FIXED">Fixed amount off ({currency})</option>
          </select>
        </FormField>
        <FormField label="Value" name="value" id={`value-${key}`} hint="1–100 for a percentage, or an amount.">
          <input id={`value-${key}`} name="value" inputMode="decimal" defaultValue={coupon?.value ?? ""} className="field-input" />
        </FormField>
        <FormField label={`Maximum discount (${currency})`} name="maxDiscount" id={`max-${key}`} hint="Optional cap for percentage coupons.">
          <input id={`max-${key}`} name="maxDiscount" inputMode="decimal" defaultValue={coupon?.maxDiscount ?? ""} className="field-input" />
        </FormField>
        <FormField label={`Minimum booking amount (${currency})`} name="minAmount" id={`min-${key}`} hint="Optional.">
          <input id={`min-${key}`} name="minAmount" inputMode="decimal" defaultValue={coupon?.minAmount ?? ""} className="field-input" />
        </FormField>
        <FormField label="Usage limit" name="usageLimit" id={`limit-${key}`} hint="Optional. Total number of times it can be used.">
          <input id={`limit-${key}`} name="usageLimit" inputMode="numeric" defaultValue={coupon?.usageLimit ?? ""} className="field-input" />
        </FormField>
        <FormField label="Valid from" name="startsOn" id={`from-${key}`} hint="Optional.">
          <input id={`from-${key}`} name="startsOn" type="date" defaultValue={coupon?.startsOn ?? ""} className="field-input" />
        </FormField>
        <FormField label="Valid until (inclusive)" name="endsOn" id={`until-${key}`} hint="Optional.">
          <input id={`until-${key}`} name="endsOn" type="date" defaultValue={coupon?.endsOn ?? ""} className="field-input" />
        </FormField>
      </div>
      <FormField label="Internal note (optional)" name="description" id={`cdesc-${key}`}>
        <input id={`cdesc-${key}`} name="description" defaultValue={coupon?.description ?? ""} maxLength={200} className="field-input" />
      </FormField>
      <Check name="isActive" defaultChecked={coupon?.isActive ?? true} label="Active" />
      <div>
        <Submit variant={coupon ? "default" : "secondary"} size="default">
          {coupon ? "Save coupon" : "Create coupon"}
        </Submit>
      </div>
    </ActionForm>
  );
}

export default async function PricingPage() {
  await requirePermission("pricing.manage");

  const [items, coupons, location] = await Promise.all([
    db.pricingItem.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.coupon.findMany({ orderBy: { createdAt: "desc" } }),
    db.location.findFirst({
      where: { isPrimary: true },
      select: { timezone: true, settings: { select: { currency: true, membershipsEnabled: true } } },
    }),
  ]);
  const currency = location?.settings?.currency ?? "INR";
  const tz = location?.timezone ?? "Asia/Kolkata";
  const membershipsEnabled = location?.settings?.membershipsEnabled ?? false;
  const now = new Date();

  return (
    <>
      <PageHeader
        title="Pricing & offers"
        description="Packages, offers, memberships and coupons shown to customers."
      />

      <p className="mb-6 rounded-xl border border-line bg-white/[0.03] px-4 py-3 text-sm text-muted-foreground">
        Hourly rates are set per station.{" "}
        <Link href="/admin/stations" className="text-foreground underline underline-offset-4">
          Go to Stations
        </Link>{" "}
        to change them. Nothing here is shown publicly until you add it.
      </p>

      <div className="grid gap-6">
        {GROUPS.map((group) => {
          const groupItems = items.filter((i) => i.kind === group.kind);
          return (
            <Section
              key={group.kind}
              title={group.title}
              description={group.description}
              actions={
                group.kind === "MEMBERSHIP" && !membershipsEnabled ? (
                  <Pill tone="warning">Memberships are off in Settings</Pill>
                ) : undefined
              }
            >
              <div className="grid gap-2">
                {groupItems.length === 0 && (
                  <p className="text-sm text-muted-foreground">Nothing added yet.</p>
                )}
                {groupItems.map((item) => {
                  const values: ItemValues = {
                    id: item.id,
                    name: item.name,
                    description: item.description,
                    price: item.price === null ? null : Number(item.price),
                    durationMinutes: item.durationMinutes,
                    badge: item.badge,
                    isActive: item.isActive,
                    sortOrder: item.sortOrder,
                  };
                  return (
                    <Disclosure
                      key={item.id}
                      summary={
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-medium">{item.name}</span>
                          <span className="text-muted-foreground">
                            {values.price === null ? "Price not set" : formatMoney(values.price, currency)}
                            {item.durationMinutes ? ` · ${durationLabel(item.durationMinutes)}` : ""}
                          </span>
                          {item.badge && <Pill tone="volt">{item.badge}</Pill>}
                          {item.isActive ? <Pill tone="success">Showing</Pill> : <Pill>Hidden</Pill>}
                        </div>
                      }
                    >
                      <div className="grid gap-4">
                        <ItemForm kind={group.kind} item={values} currency={currency} />
                        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                          <ActionButton action={togglePricingItem} fields={{ id: item.id }}>
                            {item.isActive ? "Hide" : "Show"}
                          </ActionButton>
                          <ActionButton
                            action={deletePricingItem}
                            fields={{ id: item.id }}
                            confirm={`Delete “${item.name}”?`}
                            variant="destructive"
                          >
                            <Trash2 aria-hidden /> Delete
                          </ActionButton>
                        </div>
                      </div>
                    </Disclosure>
                  );
                })}
                <Disclosure
                  className="border-dashed"
                  summary={
                    <span className="flex items-center gap-2 font-medium">
                      <Plus className="size-4" aria-hidden /> {group.add}
                    </span>
                  }
                >
                  <ItemForm kind={group.kind} currency={currency} />
                </Disclosure>
              </div>
            </Section>
          );
        })}

        <Section title="Discount coupons" description="Codes customers can enter when booking.">
          <div className="grid gap-2">
            {coupons.length === 0 && <p className="text-sm text-muted-foreground">No coupons yet.</p>}
            {coupons.map((coupon) => {
              const values: CouponValues = {
                id: coupon.id,
                code: coupon.code,
                description: coupon.description,
                type: coupon.type,
                value: Number(coupon.value),
                maxDiscount: coupon.maxDiscount === null ? null : Number(coupon.maxDiscount),
                minAmount: coupon.minAmount === null ? null : Number(coupon.minAmount),
                startsOn: coupon.startsAt ? localParts(coupon.startsAt, tz).dateStr : "",
                endsOn: coupon.endsAt ? localParts(coupon.endsAt, tz).dateStr : "",
                usageLimit: coupon.usageLimit,
                isActive: coupon.isActive,
              };
              const expired = coupon.endsAt !== null && coupon.endsAt < now;
              const notStarted = coupon.startsAt !== null && coupon.startsAt > now;
              const usedUp = coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit;
              return (
                <Disclosure
                  key={coupon.id}
                  summary={
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-mono font-medium tracking-wider">{coupon.code}</span>
                      <span className="text-muted-foreground">
                        {coupon.type === "PERCENT" ? `${values.value}% off` : `${formatMoney(values.value, currency)} off`}
                        {" · used "}
                        {coupon.usedCount}
                        {coupon.usageLimit !== null ? ` of ${coupon.usageLimit}` : " times"}
                        {values.endsOn ? ` · until ${formatDateStr(values.endsOn, true)}` : ""}
                      </span>
                      {!coupon.isActive ? (
                        <Pill>Off</Pill>
                      ) : expired ? (
                        <Pill tone="danger">Expired</Pill>
                      ) : usedUp ? (
                        <Pill tone="danger">Used up</Pill>
                      ) : notStarted ? (
                        <Pill tone="warning">Scheduled</Pill>
                      ) : (
                        <Pill tone="success">Active</Pill>
                      )}
                    </div>
                  }
                >
                  <div className="grid gap-4">
                    <CouponForm coupon={values} currency={currency} />
                    <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                      <ActionButton action={toggleCoupon} fields={{ id: coupon.id }}>
                        {coupon.isActive ? "Switch off" : "Switch on"}
                      </ActionButton>
                      <ActionButton
                        action={deleteCoupon}
                        fields={{ id: coupon.id }}
                        confirm={`Delete coupon ${coupon.code}?`}
                        variant="destructive"
                      >
                        <Trash2 aria-hidden /> Delete
                      </ActionButton>
                    </div>
                  </div>
                </Disclosure>
              );
            })}
            <Disclosure
              className="border-dashed"
              summary={
                <span className="flex items-center gap-2 font-medium">
                  <Plus className="size-4" aria-hidden /> Create coupon
                </span>
              }
            >
              <CouponForm currency={currency} />
            </Disclosure>
          </div>
        </Section>
      </div>
    </>
  );
}
