import type { Metadata } from "next";
import { Inbox, Plus, Star, Trash2 } from "lucide-react";
import { ActionButton, ActionForm, FormField, Submit } from "@/components/admin/action-form";
import { Check, Disclosure } from "@/components/admin/controls";
import { PageHeader, Section } from "@/components/admin/page-header";
import { EmptyState, Pill, StatusPill } from "@/components/shared/status";
import { requirePermission } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { displayPhone } from "@/lib/format";
import { formatDateTime } from "@/lib/time";
import {
  deleteMessage,
  deleteTestimonial,
  saveTestimonial,
  setMessageStatus,
  toggleTestimonial,
} from "@/server/actions/admin/content";

export const metadata: Metadata = { title: "Reviews & messages" };
export const instant = false;

type TestimonialValues = {
  id: string;
  authorName: string;
  quote: string;
  rating: number | null;
  source: string | null;
  isPublished: boolean;
  sortOrder: number;
};

function TestimonialForm({ item }: { item?: TestimonialValues }) {
  const key = item?.id ?? "new";
  return (
    <ActionForm action={saveTestimonial} resetOnSuccess={!item} closeOnSuccess className="grid gap-4">
      {item && <input type="hidden" name="id" value={item.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Customer name" name="authorName" id={`author-${key}`}>
          <input id={`author-${key}`} name="authorName" defaultValue={item?.authorName} maxLength={80} className="field-input" />
        </FormField>
        <FormField label="Source (optional)" name="source" id={`source-${key}`} hint="e.g. Google review, Instagram.">
          <input id={`source-${key}`} name="source" defaultValue={item?.source ?? ""} maxLength={60} className="field-input" />
        </FormField>
      </div>
      <FormField label="Review" name="quote" id={`quote-${key}`} hint="Use the customer's own words.">
        <textarea id={`quote-${key}`} name="quote" defaultValue={item?.quote} maxLength={600} className="field-input" />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Rating (optional)" name="rating" id={`rating-${key}`}>
          <select id={`rating-${key}`} name="rating" defaultValue={item?.rating ?? ""} className="field-input">
            <option value="">No rating</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} star{n === 1 ? "" : "s"}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Display order" name="sortOrder" id={`tsort-${key}`}>
          <input id={`tsort-${key}`} name="sortOrder" type="number" min={0} max={9999} defaultValue={item?.sortOrder ?? 0} className="field-input" />
        </FormField>
      </div>
      <Check name="isPublished" defaultChecked={item?.isPublished ?? false} label="Publish on the home page" />
      <div>
        <Submit variant={item ? "default" : "secondary"} size="default">
          {item ? "Save review" : "Add review"}
        </Submit>
      </div>
    </ActionForm>
  );
}

export default async function ContentPage() {
  await requirePermission("settings.manage");

  const [testimonials, messages, location] = await Promise.all([
    db.testimonial.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }] }),
    db.contactMessage.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    db.location.findFirst({ where: { isPrimary: true }, select: { timezone: true } }),
  ]);
  const tz = location?.timezone ?? "Asia/Kolkata";
  const newCount = messages.filter((m) => m.status === "NEW").length;

  return (
    <>
      <PageHeader
        title="Reviews & messages"
        description="Customer reviews for the home page, and messages sent through the contact form."
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <Section
          title="Customer reviews"
          description="Only add genuine reviews from real customers. The home page hides this section while none are published."
        >
          <div className="grid gap-2">
            {testimonials.length === 0 && <p className="text-sm text-muted-foreground">No reviews added yet.</p>}
            {testimonials.map((t) => (
              <Disclosure
                key={t.id}
                summary={
                  <div className="grid gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{t.authorName}</span>
                      {t.rating && (
                        <span className="inline-flex items-center gap-0.5 text-xs text-warning">
                          <Star className="size-3 fill-current" aria-hidden />
                          {t.rating}
                        </span>
                      )}
                      {t.isPublished ? <Pill tone="success">Published</Pill> : <Pill>Draft</Pill>}
                    </div>
                    <p className="line-clamp-1 text-xs text-muted-foreground">{t.quote}</p>
                  </div>
                }
              >
                <div className="grid gap-4">
                  <TestimonialForm item={t} />
                  <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                    <ActionButton action={toggleTestimonial} fields={{ id: t.id }}>
                      {t.isPublished ? "Unpublish" : "Publish"}
                    </ActionButton>
                    <ActionButton
                      action={deleteTestimonial}
                      fields={{ id: t.id }}
                      confirm={`Delete the review from ${t.authorName}?`}
                      variant="destructive"
                    >
                      <Trash2 aria-hidden /> Delete
                    </ActionButton>
                  </div>
                </div>
              </Disclosure>
            ))}
            <Disclosure
              className="border-dashed"
              summary={
                <span className="flex items-center gap-2 font-medium">
                  <Plus className="size-4" aria-hidden /> Add a review
                </span>
              }
            >
              <TestimonialForm />
            </Disclosure>
          </div>
        </Section>

        <Section
          title="Contact messages"
          description="Newest first."
          actions={newCount > 0 ? <Pill tone="volt">{newCount} new</Pill> : undefined}
        >
          {messages.length === 0 ? (
            <EmptyState
              icon={<Inbox />}
              title="No messages yet"
              description="Messages sent from the contact page will appear here."
              className="py-8"
            />
          ) : (
            <ul className="grid gap-3">
              {messages.map((m) => (
                <li key={m.id} className={`rounded-xl border p-4 ${m.status === "NEW" ? "border-volt/30 bg-volt/[0.05]" : "border-line"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{m.name}</p>
                      <p className="text-xs break-words text-muted-foreground">
                        <a href={`tel:${m.phone}`} className="underline-offset-4 hover:underline">
                          {displayPhone(m.phone)}
                        </a>
                        {m.email && (
                          <>
                            {" · "}
                            <a href={`mailto:${m.email}`} className="underline-offset-4 hover:underline">
                              {m.email}
                            </a>
                          </>
                        )}
                        {" · "}
                        {formatDateTime(m.createdAt, tz)}
                      </p>
                    </div>
                    <StatusPill status={m.status} />
                  </div>
                  <p className="mt-3 text-sm break-words whitespace-pre-wrap text-foreground/90">{m.message}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <ActionButton
                      action={setMessageStatus}
                      fields={{ id: m.id, status: m.status === "NEW" ? "HANDLED" : "NEW" }}
                    >
                      {m.status === "NEW" ? "Mark handled" : "Mark as new"}
                    </ActionButton>
                    <ActionButton
                      action={deleteMessage}
                      fields={{ id: m.id }}
                      confirm={`Delete the message from ${m.name}?`}
                      variant="ghost"
                    >
                      <Trash2 aria-hidden /> Delete
                    </ActionButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
