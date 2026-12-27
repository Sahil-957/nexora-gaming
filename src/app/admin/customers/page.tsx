import type { Metadata } from "next";
import Link from "next/link";
import { Search, Users } from "lucide-react";
import { TableScroll, td, th } from "@/components/admin/controls";
import { PageHeader, Section } from "@/components/admin/page-header";
import { EmptyState, Pill } from "@/components/shared/status";
import { buttonVariants } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { displayPhone, formatMoney } from "@/lib/format";
import { formatDate } from "@/lib/time";
import { listCustomers } from "@/server/services/admin-customers";

export const metadata: Metadata = { title: "Customers" };
export const instant = false;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CustomersPage(props: PageProps<"/admin/customers">) {
  await requirePermission("customers.view");
  const params = await props.searchParams;
  const q = first(params.q)?.trim().slice(0, 80) ?? "";
  const requestedPage = Number.parseInt(first(params.page) ?? "1", 10);
  const page = Number.isFinite(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 10_000) : 1;

  const [{ rows, total, pages }, location] = await Promise.all([
    listCustomers(q, page),
    db.location.findFirst({ where: { isPrimary: true }, select: { timezone: true, settings: { select: { currency: true } } } }),
  ]);
  const currency = location?.settings?.currency ?? "INR";
  const tz = location?.timezone ?? "Asia/Kolkata";

  const pageHref = (target: number) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (target > 1) search.set("page", String(target));
    const query = search.toString();
    return query ? `/admin/customers?${query}` : "/admin/customers";
  };

  return (
    <>
      <PageHeader
        title="Customers"
        description="Everyone with a customer account. Guests who book without signing in appear once they sign in with the same number."
      />

      <form action="/admin/customers" className="mb-4 flex gap-2" role="search">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search by name, phone or email"
            aria-label="Search customers"
            className="field-input pl-9"
          />
        </div>
        <button type="submit" className={buttonVariants({ variant: "secondary", size: "lg", className: "h-11 px-4" })}>
          Search
        </button>
        {q && (
          <Link href="/admin/customers" className={buttonVariants({ variant: "ghost", size: "lg", className: "h-11 px-3" })}>
            Clear
          </Link>
        )}
      </form>

      {rows.length === 0 ? (
        q ? (
          <EmptyState icon={<Search />} title={`No customers match “${q}”`} description="Check the spelling or search by phone number." />
        ) : (
          <EmptyState
            icon={<Users />}
            title="No customers yet"
            description="Customer accounts are created when someone signs in with their mobile number."
          />
        )
      ) : (
        <Section>
          <TableScroll>
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>Customer</th>
                  <th className={th}>Contact</th>
                  <th className={`${th} text-right`}>Bookings</th>
                  <th className={`${th} text-right`}>Spent</th>
                  <th className={th}>Last booking</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((c) => (
                  <tr key={c.id} className="transition-colors hover:bg-white/[0.02]">
                    <td className={td}>
                      <Link href={`/admin/customers/${c.id}`} className="font-medium underline-offset-4 hover:underline">
                        {c.name || "Unnamed customer"}
                      </Link>
                      <p className="text-xs text-muted-foreground">Joined {formatDate(c.createdAt, tz)}</p>
                    </td>
                    <td className={td}>
                      <p className="whitespace-nowrap">{displayPhone(c.phone)}</p>
                      {c.email && <p className="text-xs text-muted-foreground">{c.email}</p>}
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{c.bookings}</td>
                    <td className={`${td} text-right tabular-nums`}>{formatMoney(c.spent, currency)}</td>
                    <td className={`${td} whitespace-nowrap text-muted-foreground`}>
                      {c.lastBookingAt ? formatDate(c.lastBookingAt, tz) : "—"}
                    </td>
                    <td className={td}>
                      {c.status === "ACTIVE" ? <Pill tone="success">Active</Pill> : <Pill tone="danger">Suspended</Pill>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm text-muted-foreground">
            <p>
              {total} customer{total === 1 ? "" : "s"}
              {pages > 1 ? ` · page ${Math.min(page, pages)} of ${pages}` : ""}
            </p>
            {pages > 1 && (
              <div className="flex gap-2">
                {page > 1 && (
                  <Link href={pageHref(page - 1)} className={buttonVariants({ variant: "outline" })}>
                    Previous
                  </Link>
                )}
                {page < pages && (
                  <Link href={pageHref(page + 1)} className={buttonVariants({ variant: "outline" })}>
                    Next
                  </Link>
                )}
              </div>
            )}
          </div>
        </Section>
      )}
    </>
  );
}
