import type { Totals } from "@/lib/guests/model";

export function TotalsPanel({ sum }: { sum: Totals }) {
  const parts = [
    { label: "Attending", n: sum.attending, bar: "bg-emerald" },
    { label: "Pending", n: sum.pending, bar: "bg-gold-light" },
    { label: "Declined", n: sum.declined, bar: "bg-burgundy" },
  ];
  return (
    <section aria-label="Totals" className="grid gap-8 md:grid-cols-[3fr_2fr] md:gap-12">
      <div>
        <p className="font-display text-5xl font-semibold text-emerald sm:text-6xl">
          <span data-testid="attending">{sum.attending}</span>
          <span className="text-3xl font-medium text-ink-soft sm:text-4xl">
            {" "}
            attending of <span data-testid="invited">{sum.invited}</span> invited
          </span>
        </p>
        <p className="mt-2 max-w-prose text-sm text-ink-soft">
          Track who&apos;s coming, and record each guest&apos;s meal and dietary needs.
        </p>
        <div className="mt-5 flex h-3 gap-0.5" aria-hidden>
          {parts.map((p) => p.n > 0 && <div key={p.label} className={p.bar} style={{ flexGrow: p.n }} />)}
        </div>
        <dl className="mt-3 flex flex-wrap gap-x-7 gap-y-1">
          {parts.map((p) => (
            <div key={p.label} className="flex items-center gap-2">
              <span className={`size-3 ${p.bar}`} aria-hidden />
              <dt>{p.label}</dt>
              <dd className="font-semibold tabular-nums">{p.n}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div>
        <h2 className="font-display text-2xl font-semibold">Meals for attending guests</h2>
        <dl className="mt-2 grid grid-cols-2 gap-x-8">
          {sum.meals.map((m) => (
            <div key={m.name} className="flex justify-between gap-3 border-b border-cream-deep py-1">
              <dt className="min-w-0 break-words">{m.name}</dt>
              <dd className="font-semibold tabular-nums">{m.count}</dd>
            </div>
          ))}
          <div className={`flex justify-between gap-3 border-b border-cream-deep py-1 ${sum.mealMissing ? "text-burgundy" : ""}`}>
            <dt>Not chosen</dt>
            <dd className="font-semibold tabular-nums">{sum.mealMissing}</dd>
          </div>
          <div className="flex justify-between gap-3 border-b border-cream-deep py-1">
            <dt>Dietary needs</dt>
            <dd className="font-semibold tabular-nums">{sum.dietary}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
