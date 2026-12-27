import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton, ActionForm, FormField, Submit } from "@/components/admin/action-form";
import { TableScroll, td, th } from "@/components/admin/controls";
import { PageHeader, Section } from "@/components/admin/page-header";
import { EmptyState, Pill, StatusPill } from "@/components/shared/status";
import { can, requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { displayPhone, formatMoney } from "@/lib/format";
import { durationLabel, formatDate, formatDateTime } from "@/lib/time";
import { saveCustomerNotes, setCustomerStatus } from "@/server/actions/admin/customers";
import { customerBookingsWhere } from "@/server/services/admin-customers";

export const metadata: Metadata = { title: "Customer" };
export const instant = false;

export default async function CustomerPage(props: PageProps<"/admin/customers/[id]">) {
  const viewer = await requirePermission("customers.view");
  const canManage = can(viewer, "customers.manage");
  const { id } = await props.params;

  const [customer, location] = await Promise.all([
    db.user.findFirst({
      where: { id, role: { key: "CUSTOMER" } },
      include: { profile: true, _count: { select: { favourites: true } } },
    }),
    db.location.findFirst({ where: { isPrimary: true }, select: { timezone: true, settings: { select: { currency: true } } } }),
  ]);
  if (!customer) notFound();

  const currency = location?.settings?.currency ?? "INR";
  const tz = location?.timezone ?? "Asia/Kolkata";

  const bookings = await db.booking.findMany({
    where: customerBookingsWhere(customer),
    orderBy: { startAt: "desc" },
    take: 200,
    select: {
      id: true,
      reference: true,
      startAt: true,
      durationMinutes: true,
      status: true,
      total: true,
      station: { select: { name: true } },
      payments: { where: { status: "PAID" }, select: { amount: true } },
    },
  });

  const spent = bookings.reduce((sum, b) => sum + b.payments.reduce((s, p) => s + Number(p.amount), 0), 0);
  const completed = bookings.filter((b) => b.status === "COMPLETED").length;
  const cancelled = bookings.filter((b) => b.status === "CANCELLED" || b.status === "NO_SHOW").length;
  const minutesPlayed = bookings.filter((b) => b.status === "COMPLETED").reduce((sum, b) => sum + b.durationMinutes, 0);
  const name = customer.profile?.fullName || "Unnamed customer";

  const stats = [
    { label: "Total spent", value: formatMoney(spent, currency) },
    { label: "Bookings", value: String(bookings.length) },
    { label: "Completed sessions", value: String(completed) },
    { label: "Time played", value: minutesPlayed ? durationLabel(minutesPlayed) : "—" },
  ];

  return (
    <>
      <PageHeader
        title={name}
        description={`Customer since ${formatDate(customer.createdAt, tz)}`}
        back={{ href: "/admin/customers", label: "Customers" }}
        actions={customer.status === "ACTIVE" ? <Pill tone="success">Active</Pill> : <Pill tone="danger">Suspended</Pill>}
      />

      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="panel p-4 sm:p-5">
            <p className="text-xs text-muted-foreground sm:text-sm">{stat.label}</p>
            <p className="mt-2 font-heading text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Section title="Booking history" description={cancelled > 0 ? `${cancelled} cancelled or no-show.` : undefined}>
          {bookings.length === 0 ? (
            <EmptyState title="No bookings yet" description="This customer has an account but has not booked a session." className="py-8" />
          ) : (
            <TableScroll>
              <table className="w-full min-w-[560px] border-collapse">
                <thead>
                  <tr className="border-b border-line">
                    <th className={th}>Booking</th>
                    <th className={th}>When</th>
                    <th className={th}>Station</th>
                    <th className={th}>Status</th>
                    <th className={`${th} text-right`}>Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {bookings.map((b) => {
                    const paid = b.payments.reduce((s, p) => s + Number(p.amount), 0);
                    return (
                      <tr key={b.id} className="transition-colors hover:bg-white/[0.02]">
                        <td className={td}>
                          <Link href={`/admin/bookings/${b.id}`} className="font-mono text-sm underline-offset-4 hover:underline">
                            {b.reference}
                          </Link>
                        </td>
                        <td className={`${td} whitespace-nowrap`}>
                          {formatDateTime(b.startAt, tz)}
                          <span className="text-xs text-muted-foreground"> · {durationLabel(b.durationMinutes)}</span>
                        </td>
                        <td className={td}>{b.station.name}</td>
                        <td className={td}>
                          <StatusPill status={b.status} />
                        </td>
                        <td className={`${td} text-right tabular-nums`}>
                          {formatMoney(paid, currency)}
                          {b.total !== null && (
                            <span className="block text-xs text-muted-foreground">of {formatMoney(Number(b.total), currency)}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableScroll>
          )}
        </Section>

        <div className="grid content-start gap-6">
          <Section title="Profile">
            <dl className="grid gap-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Phone</dt>
                <dd className="text-right">
                  {customer.phone ? (
                    <a href={`tel:${customer.phone}`} className="underline-offset-4 hover:underline">
                      {displayPhone(customer.phone)}
                    </a>
                  ) : (
                    "—"
                  )}
                  {customer.phoneVerifiedAt && <span className="block text-xs text-success">Verified</span>}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Email</dt>
                <dd className="min-w-0 text-right break-words">{customer.email ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Last sign-in</dt>
                <dd className="text-right">{customer.lastLoginAt ? formatDateTime(customer.lastLoginAt, tz) : "Never"}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-muted-foreground">Favourite games</dt>
                <dd>{customer._count.favourites}</dd>
              </div>
            </dl>
          </Section>

          <Section title="Internal notes" description="Only visible to your team.">
            {canManage ? (
              <ActionForm action={saveCustomerNotes} className="grid gap-3">
                <input type="hidden" name="id" value={customer.id} />
                <FormField label="Notes" name="notes">
                  <textarea
                    id="notes"
                    name="notes"
                    defaultValue={customer.profile?.notes ?? ""}
                    maxLength={2000}
                    placeholder="Preferences, incidents, anything staff should know."
                    className="field-input min-h-28"
                  />
                </FormField>
                <div>
                  <Submit variant="secondary" size="default">
                    Save notes
                  </Submit>
                </div>
              </ActionForm>
            ) : (
              <p className="text-sm whitespace-pre-wrap text-muted-foreground">{customer.profile?.notes || "No notes."}</p>
            )}
          </Section>

          {canManage && (
            <Section title="Account access">
              {customer.status === "ACTIVE" ? (
                <div className="grid gap-3">
                  <p className="text-sm text-muted-foreground">
                    Suspending signs the customer out and blocks sign-in. Existing bookings are not cancelled.
                  </p>
                  <div>
                    <ActionButton
                      action={setCustomerStatus}
                      fields={{ id: customer.id, status: "SUSPENDED" }}
                      confirm={`Suspend ${name}'s account?`}
                      variant="destructive"
                      size="default"
                    >
                      Suspend account
                    </ActionButton>
                  </div>
                </div>
              ) : (
                <div className="grid gap-3">
                  <p className="text-sm text-muted-foreground">This account is suspended and cannot sign in.</p>
                  <div>
                    <ActionButton action={setCustomerStatus} fields={{ id: customer.id, status: "ACTIVE" }} size="default">
                      Reactivate account
                    </ActionButton>
                  </div>
                </div>
              )}
            </Section>
          )}
        </div>
      </div>
    </>
  );
}
