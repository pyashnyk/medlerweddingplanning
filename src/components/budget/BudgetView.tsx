"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { bookedFirst, byCategory, MAIN_CATEGORY, totalsOf, UPCOMING_DAYS, type BudgetData, type Line } from "@/lib/budget/model";
import { money } from "@/lib/money";
import { useReady } from "../useReady";
import { DueDates } from "./DueDates";
import { DueList } from "./DueList";
import { LineRow } from "./LineRow";

export function BudgetView({ data }: { data: BudgetData }) {
  const router = useRouter();
  const ready = useReady();
  const [by, setBy] = useState<"category" | "vendor">("category");
  const [dating, setDating] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);

  const { totals: t, lines } = data;
  const over = t.cost - t.estimated;
  const groups: { name: string; lines: Line[] }[] =
    by === "category"
      ? data.categorized
        ? byCategory(lines).map((g) => ({ ...g, name: g.name || "No cost category yet" }))
        : [{ name: "", lines }]
      : [...new Set(lines.map((l) => l.vendors.join(", ")))]
          .sort((a, b) => (a ? (b ? a.localeCompare(b) : -1) : 1))
          .map((v) => ({ name: v || "No vendor yet", lines: lines.filter((l) => l.vendors.join(", ") === v) }));

  return (
    <fieldset disabled={!ready} className="min-w-0">
      <h1 className="sr-only">Budget</h1>
      <section aria-label="Totals" className="grid gap-8 md:grid-cols-[3fr_2fr] md:gap-12">
        <div>
          {data.categorized && <p className="mb-1 font-semibold">{MAIN_CATEGORY} costs only</p>}
          <p className="font-display text-5xl font-semibold text-emerald sm:text-6xl">
            <span data-testid="remaining">{money(t.remaining)}</span>
            <span className="text-3xl font-medium text-ink-soft sm:text-4xl"> left to pay</span>
          </p>
          {data.categorized && (
            <p className="mt-2 max-w-prose text-sm text-ink-soft">
              This is the cost of the wedding day itself. It doesn&apos;t include the rehearsal dinner or bride and
              groom-specific expenses, such as day-of attire.
            </p>
          )}
          <div className="mt-5 flex h-3 gap-0.5" aria-hidden>
            {t.paid > 0 && <div className="bg-emerald" style={{ flexGrow: t.paid }} />}
            {t.remaining > 0 && <div className="bg-gold-light" style={{ flexGrow: t.remaining }} />}
          </div>
          <dl className="mt-3 flex flex-wrap gap-x-7 gap-y-1">
            <div className="flex items-center gap-2">
              <span className="size-3 bg-emerald" aria-hidden />
              <dt>Paid</dt>
              <dd className="font-semibold tabular-nums" data-testid="paid">
                {money(t.paid)}
              </dd>
            </div>
            <div className="flex items-center gap-2">
              <span className="size-3 bg-gold-light" aria-hidden />
              <dt>Remaining</dt>
              <dd className="font-semibold tabular-nums">{money(t.remaining)}</dd>
            </div>
          </dl>
        </div>
        <dl>
          {[
            ["Your budget", money(t.estimated), ""],
            ["Quoted costs", money(t.quoted), ""],
            ["Tentative, no quote yet", money(t.tentative), "text-ink-soft"],
            ["Expected cost", money(t.cost), ""],
            over > 0
              ? ["Over budget by", money(over), "text-burgundy"]
              : ["Under budget by", money(-over), "text-emerald"],
          ].map(([label, value, tone]) => (
            <div key={label} className={`flex justify-between gap-4 border-b border-cream-deep py-1.5 ${tone}`}>
              <dt>{label}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
          {t.unquoted > 0 && (
            <p className="mt-2 text-sm text-ink-soft">
              Tentative is your budget amount for the {t.unquoted} {t.unquoted === 1 ? "item" : "items"} without a quote.
            </p>
          )}
        </dl>
      </section>

      {data.issues.length > 0 && (
        <details className="mt-6 border-l-4 border-burgundy bg-white p-4" open>
          <summary className="cursor-pointer font-semibold text-burgundy">
            {data.issues.length} {data.issues.length === 1 ? "thing needs" : "things need"} attention in the sheet
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {data.issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
          <a href="/budget/setup" className="btn btn-quiet mt-3">
            Open budget setup
          </a>
        </details>
      )}

      <section className="mt-10" aria-label="Payments due">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="sprig font-display text-3xl font-semibold text-emerald">Payments due</h2>
          {!dating && (
            <button className="btn btn-primary" onClick={() => setDating(true)}>
              Enter due dates
            </button>
          )}
        </div>
        {dating && (
          <DueDates
            lines={lines}
            onCancel={() => setDating(false)}
            onDone={(text) => {
              setDating(false);
              setNotice({ tone: "ok", text });
            }}
          />
        )}
        <p className="mt-2 max-w-prose text-sm text-ink-soft">
          Payments are grouped by how soon they&apos;re due. Overdue payments show in red, and payments due in the next{" "}
          {UPCOMING_DAYS} days show in gold. Everything else is listed under Later or No due date yet.
          {data.categorized && " This includes every cost category."}
        </p>
        <DueList dues={data.dues} today={data.today} upcomingDays={UPCOMING_DAYS} onNotice={setNotice} />
      </section>

      <section className="mt-12" aria-label="All costs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="sprig font-display text-3xl font-semibold text-emerald">All costs</h2>
          <select
            className="field w-auto"
            aria-label="Group costs"
            value={by}
            onChange={(e) => setBy(e.target.value as "category" | "vendor")}
          >
            <option value="category">By cost category</option>
            <option value="vendor">By vendor</option>
          </select>
        </div>
        {lines.some((l) => !l.booked) && (
          <p className="mt-2 max-w-prose text-sm text-ink-soft">
            Anything not booked yet is in blue at the bottom of each list.
          </p>
        )}
        <div className="mt-3 hidden grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_5rem] gap-3 border-b border-gold px-4 pb-2 text-right text-sm font-semibold lg:grid">
          <span className="text-left">{by === "vendor" ? "Item" : "Vendor"}</span>
          <span>Your budget</span>
          <span>Quoted cost</span>
          <span>Paid</span>
          <span>Remaining</span>
          <span />
        </div>
        {groups.map((g) => (
          <div key={g.name || "all"} className={g.name ? "mt-6" : "mt-3 lg:mt-0"}>
            {g.name && (
              <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-gold pb-1">
                <h3 className="font-display text-xl font-semibold text-emerald">{g.name}</h3>
                <Subtotal lines={g.lines} />
              </div>
            )}
            <ul className="divide-y divide-cream-deep bg-white">
              {bookedFirst(g.lines).map((l) => (
                <LineRow key={l.id} line={l} today={data.today} underVendor={by === "vendor"} onNotice={setNotice} />
              ))}
            </ul>
          </div>
        ))}
        <p className="mt-4 text-sm text-ink-soft">
          To add an item, insert a row above the Total row in your sheet, then open{" "}
          <a href="/budget/setup" className="font-semibold text-emerald underline underline-offset-2">
            budget setup
          </a>
          .
        </p>
      </section>

      {notice && (
        <div
          role="status"
          className={`fixed inset-x-4 bottom-4 mx-auto w-fit max-w-lg rounded px-4 py-3 text-sm text-white shadow-lg ${
            notice.tone === "bad" ? "bg-burgundy" : "bg-emerald-deep"
          }`}
        >
          <span>{notice.text}</span>
          <button className="ml-4 font-semibold underline underline-offset-4" onClick={() => setNotice(null)}>
            Close
          </button>
        </div>
      )}
    </fieldset>
  );
}

function Subtotal({ lines }: { lines: Line[] }) {
  const t = totalsOf(lines);
  return (
    <span className="text-sm tabular-nums">
      {[
        t.quoted > 0 && `${money(t.quoted)} quoted`,
        t.tentative > 0 && `${money(t.tentative)} tentative`,
        `${money(t.remaining)} remaining`,
      ]
        .filter(Boolean)
        .join(" · ")}
    </span>
  );
}
