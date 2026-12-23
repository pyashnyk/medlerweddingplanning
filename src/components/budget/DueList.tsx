"use client";

import { useState, useTransition } from "react";
import { createPayment, savePayment } from "@/app/actions";
import type { Due } from "@/lib/budget/model";
import { formatDay } from "@/lib/dates";
import { money } from "@/lib/money";
import { heading } from "./heading";
import { conflictText, settle, type Notify } from "./save";

export function DueList({
  dues,
  today,
  upcomingDays,
  onNotice,
}: {
  dues: Due[];
  today: string;
  upcomingDays: number;
  onNotice: Notify;
}) {
  const groups = [
    { when: "overdue", title: "Overdue", tone: "border-burgundy bg-burgundy-wash", head: "text-burgundy" },
    { when: "upcoming", title: `Due in the next ${upcomingDays} days`, tone: "border-gold bg-[#fbf1d9]", head: "" },
    { when: "later", title: "Later", tone: "border-emerald/40 bg-white", head: "text-emerald" },
    { when: "undated", title: "No due date yet", tone: "border-cream-deep bg-white", head: "text-ink-soft" },
  ] as const;
  return (
    <>
      {dues.length === 0 && <p className="mt-2">Nothing is due.</p>}
      {groups.map((g) => {
        const items = dues.filter((d) => d.when === g.when);
        if (!items.length) return null;
        return (
          <div key={g.when} className="mt-5">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className={`font-semibold ${g.head}`}>{g.title}</h3>
              <span className="text-sm font-semibold tabular-nums">{money(items.reduce((s, d) => s + d.amount, 0))}</span>
            </div>
            <ul className={`mt-2 divide-y divide-ink/10 border-l-4 ${g.tone}`}>
              {items.map((d) => (
                <DueRow key={d.key} due={d} today={today} onNotice={onNotice} />
              ))}
            </ul>
          </div>
        );
      })}
    </>
  );
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
function relative(due: string, today: string) {
  const n = daysBetween(today, due);
  if (n === 0) return "today";
  const days = Math.abs(n) === 1 ? "1 day" : `${Math.abs(n)} days`;
  return n < 0 ? `${days} late` : `in ${days}`;
}

function DueRow({ due: d, today, onNotice }: { due: Due; today: string; onNotice: Notify }) {
  const [paying, setPaying] = useState(false);
  const [paidOn, setPaidOn] = useState(today);
  const [busy, start] = useTransition();
  const { title, sub } = heading(d.name, d.vendors);
  // A final bill is the usual case, so only deposits and other payments are labelled.
  const type = d.type === "Final bill" ? "" : d.type.toLowerCase();

  const pay = () =>
    start(async () => {
      const p = d.payment;
      const result = await settle(
        p
          ? savePayment(p.id, [
              { field: "status", from: p.statusExact, to: "Paid" },
              { field: "paidOn", from: p.paidOn.exact, to: paidOn },
              // Unchanged, but checked, so you can't confirm an amount that just changed.
              { field: "amount", from: p.amount.exact, to: d.amount },
            ])
          : createPayment({
              lineId: d.lineId,
              type: "Final bill",
              amount: d.amount,
              status: "Paid",
              due: d.due,
              paidOn,
              notes: "",
              expectFinalBill: d.amount,
            }),
      );
      if (result.ok) onNotice({ tone: result.warning ? "bad" : "ok", text: result.warning ?? `${d.name} marked paid` });
      else onNotice({ tone: "bad", text: conflictText(result) || result.message });
      setPaying(false);
    });

  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
      <div className="col-span-2 min-w-0 sm:col-span-1">
        <p className="break-words font-semibold">
          {title}
          {!sub && type && <span className="font-normal"> {type}</span>}
        </p>
        <p className="text-sm text-ink-soft">
          {[sub && `${sub} ${type}`.trim(), d.due && `${formatDay(d.due)}, ${relative(d.due, today)}`].filter(Boolean).join(" · ")}
        </p>
      </div>
      <p className="text-lg font-semibold tabular-nums">{money(d.amount)}</p>
      {paying ? (
        <div className="col-span-2 flex flex-wrap items-end gap-2 sm:col-span-1">
          <label className="text-sm">
            Date paid
            <input
              type="date"
              className="field mt-1"
              value={paidOn}
              onChange={(e) => setPaidOn(e.target.value)}
              required
            />
          </label>
          <button className="btn btn-primary" disabled={busy || !paidOn} onClick={pay}>
            {busy ? "Saving…" : "Confirm"}
          </button>
          <button className="btn btn-quiet" disabled={busy} onClick={() => setPaying(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button
          className="btn btn-quiet justify-self-start"
          aria-label={`Mark ${d.name} ${d.type.toLowerCase()} as paid`}
          onClick={() => setPaying(true)}
        >
          Mark paid
        </button>
      )}
    </li>
  );
}
