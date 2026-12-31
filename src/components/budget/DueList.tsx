"use client";

import { useState, useTransition } from "react";
import { createPayment, savePayment } from "@/app/actions";
import { toBills, type Bill, type Due } from "@/lib/budget/model";
import { formatDay } from "@/lib/dates";
import { money, parseMoney } from "@/lib/money";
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
  const bills = toBills(dues);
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
        const items = bills.filter((b) => b.when === g.when);
        const total = items.reduce((t, b) => t + b.amount, 0);
        if (!items.length) return null;
        return (
          <div key={g.when} className="mt-5">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className={`font-semibold ${g.head}`}>{g.title}</h3>
              <span className="text-sm font-semibold tabular-nums">{money(total)}</span>
            </div>
            <ul className={`mt-2 divide-y divide-ink/10 border-l-4 ${g.tone}`}>
              {items.map((b) => (
                <BillRow key={b.lineId} bill={b} today={today} onNotice={onNotice} />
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

const partName = (d: Due) => d.type.toLowerCase();

function BillRow({ bill, today, onNotice }: { bill: Bill; today: string; onNotice: Notify }) {
  const next = bill.parts[0];
  const split = bill.parts.length > 1;
  const [paying, setPaying] = useState(false);
  const [paidOn, setPaidOn] = useState(today);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const { title, sub } = heading(bill.name, bill.vendors);
  // A lone final bill is the usual case, so only other payments are labelled.
  const type = split || next.type === "Final bill" ? "" : partName(next);
  const date = (d: Due) => d.due && `${formatDay(d.due)}, ${relative(d.due, today)}`;

  const pay = () => {
    const p = next.payment;
    const paid = p ? parseMoney(amount) : next.amount;
    if (!paid) return setError("Enter an amount like 1250 or 1,250.50.");
    if (p && paid > bill.amount) return setError(`That's more than the ${money(bill.amount)} left to pay.`);
    start(async () => {
      const result = await settle(
        p
          ? savePayment(p.id, [
              { field: "status", from: p.statusExact, to: "Paid" },
              { field: "paidOn", from: p.paidOn.exact, to: paidOn },
              // Checked even when unchanged, so you can't confirm an amount that just changed.
              { field: "amount", from: p.amount.exact, to: paid },
            ])
          : createPayment({
              lineId: next.lineId,
              type: "Final bill",
              amount: next.amount,
              status: "Paid",
              due: next.due,
              paidOn,
              notes: "",
              expectFinalBill: next.amount,
            }),
      );
      const done = split ? `${title} ${partName(next)} recorded` : `${bill.name} marked paid`;
      if (result.ok) onNotice({ tone: result.warning ? "bad" : "ok", text: result.warning ?? done });
      else onNotice({ tone: "bad", text: conflictText(result) || result.message });
      setPaying(false);
    });
  };

  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
      <div className="col-span-2 min-w-0 sm:col-span-1">
        <p className="break-words font-semibold">
          {title}
          {!sub && type && <span className="font-normal"> {type}</span>}
        </p>
        <p className="text-sm text-ink-soft">
          {[sub && `${sub} ${type}`.trim(), !split && date(next)].filter(Boolean).join(" · ")}
        </p>
        {split && (
          <ul className="mt-1 text-sm">
            {bill.parts.map((d) => (
              <li key={d.key}>
                {money(d.amount)} {d.type === "Final bill" ? "balance" : partName(d)}
                <span className="text-ink-soft">{date(d) ? `, ${date(d)}` : ", no due date yet"}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-lg font-semibold tabular-nums">
        {money(bill.amount)}
        {bill.parts.some((d) => d.tentative) && (
          <span className="block text-xs font-normal text-ink-soft">tentative, no quote yet</span>
        )}
      </p>
      {paying ? (
        <form
          className="col-span-2 flex flex-wrap items-end gap-2 sm:col-span-3"
          onSubmit={(e) => {
            e.preventDefault();
            pay();
          }}
        >
          {next.payment && (
            <label className="text-sm">
              Amount paid
              <input
                className="field mt-1"
                inputMode="decimal"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
          )}
          <label className="text-sm">
            Date paid
            <input type="date" className="field mt-1" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} required />
          </label>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Confirm"}
          </button>
          <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setPaying(false)}>
            Cancel
          </button>
          {error && (
            <p role="alert" className="basis-full text-sm text-burgundy">
              {error}
            </p>
          )}
        </form>
      ) : (
        <button
          className="btn btn-quiet justify-self-start"
          aria-label={split ? `Record ${title} ${partName(next)}` : `Mark ${bill.name} ${partName(next)} as paid`}
          onClick={() => {
            setAmount(next.amount.toFixed(2));
            setError("");
            setPaying(true);
          }}
        >
          {split ? `Record ${partName(next)}` : "Mark paid"}
        </button>
      )}
    </li>
  );
}
