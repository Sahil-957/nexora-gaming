/** Title band shared by the inner public pages. */
export function PageHero({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="relative -mt-16 overflow-hidden border-b-2 border-white/10 pt-16">
      <div aria-hidden className="bg-grid mask-fade-b pointer-events-none absolute inset-0" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[50rem] max-w-full -translate-x-1/2 rounded-full bg-volt/20 blur-[110px]"
      />
      <div className="container-x relative grid gap-5 py-14 sm:py-20">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="display max-w-3xl text-4xl sm:text-6xl">{title}</h1>
        {description && <p className="max-w-xl text-muted-foreground sm:text-lg">{description}</p>}
        {children}
      </div>
    </section>
  );
}
