"use client";

import { useState, useTransition } from "react";
import { saveLine } from "@/app/actions";
import type { Line, Payment } from "@/lib/budget/model";
import { formatDay } from "@/lib/dates";
import { money } from "@/lib/money";
import { heading } from "./heading";
import { LineForm } from "./LineForm";
import { PaymentForm } from "./PaymentForm";
import { conflictText, settle, type Notify } from "./save";

export function LineRow({
  line: l,
  today,
  underVendor,
  onNotice,
}: {
  line: Line;
  today: string;
  /** True when a heading above already names the vendor. */
  underVendor: boolean;
  onNotice: Notify;
}) {
  const { title, sub } = underVendor ? { title: l.name, sub: null } : heading(l.name, l.vendors);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<"line" | "new" | string | null>(null);
  const over = l.quoted.value !== null && l.estimated.value !== null ? l.quoted.value - l.estimated.value : 0;
  const cells = [
    ["Your budget", l.estimated.value === null ? "None" : money(l.estimated.value), ""],
    ["Quoted cost", l.quoted.value === null ? "No quote yet" : money(l.quoted.value), over > 0 ? "text-burgundy" : ""],
    ["Paid", money(l.paid), ""],
    [
      "Remaining",
      l.remaining < 0 ? `${money(-l.remaining)} overpaid` : money(l.remaining),
      l.remaining < 0 ? "text-burgundy" : "font-semibold",
    ],
  ] as const;
  const done = (text: string) => {
    setEditing(null);
    onNotice({ tone: "ok", text });
  };

  return (
    <li className={l.booked ? "" : "bg-slate-wash shadow-[inset_4px_0_0_var(--color-slate)]"}>
      <div className="grid grid-cols-2 items-center gap-x-3 gap-y-2 p-4 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_5rem]">
        <div className="col-span-2 min-w-0 lg:col-span-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
            <span className="min-w-0 break-words">{title}</span>
            {!l.booked && (
              <span className="rounded-full bg-slate px-2 py-0.5 text-xs font-semibold text-white">Not booked yet</span>
            )}
          </p>
          <p className="text-sm text-ink-soft">
            {[
              sub ?? (underVendor ? l.category : l.booked && "No vendor yet"),
              l.finalDue.value && `due ${formatDay(l.finalDue.value)}`,
              over > 0 && `${money(over)} over budget`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {cells.map(([label, value, tone]) => (
          <p key={label} className={`tabular-nums lg:text-right ${tone}`}>
            <span className="block text-xs font-normal text-ink-soft lg:sr-only">{label}</span>
            {value}
            {label === "Remaining" && l.quoted.value === null && l.remaining > 0 && (
              <span className="block text-xs font-normal text-ink-soft">tentative</span>
            )}
          </p>
        ))}
        <button
          className="min-h-10 justify-self-start text-sm font-semibold text-emerald underline underline-offset-4 lg:justify-self-end"
          aria-expanded={open}
          aria-label={`${open ? "Close" : "Open"} ${l.name}`}
          onClick={() => {
            setOpen(!open);
            setEditing(null);
          }}
        >
          {open ? "Close" : "Open"}
        </button>
      </div>

      {open && (
        <div className="border-t border-cream-deep bg-cream/60 p-4 sm:p-6">
          <SheetMismatch line={l} onNotice={onNotice} />
          <h4 className="font-semibold">Payments</h4>
          {l.payments.length === 0 && <p className="mt-1 text-ink-soft">None recorded yet.</p>}
          <ul className="divide-y divide-cream-deep">
            {l.payments.map((p) =>
              editing === p.id ? (
                <li key={p.id} className="py-3">
                  <PaymentForm line={l} payment={p} today={today} onDone={done} onCancel={() => setEditing(null)} />
                </li>
              ) : (
                <li key={p.id} className="flex flex-wrap items-center gap-x-4 py-2">
                  <span className="w-28 font-semibold tabular-nums">{money(p.amount.value!)}</span>
                  <span className="min-w-0 flex-1 break-words">
                    {p.type}, {describe(p)}
                    {p.notes && <span className="block text-sm text-ink-soft">{p.notes}</span>}
                  </span>
                  <button
                    className="min-h-10 text-sm text-emerald underline underline-offset-4"
                    aria-label={`Edit ${l.name} ${p.type.toLowerCase()}`}
                    onClick={() => setEditing(p.id)}
                  >
                    Edit
                  </button>
                </li>
              ),
            )}
          </ul>
          {editing === "new" && (
            <PaymentForm line={l} today={today} onDone={done} onCancel={() => setEditing(null)} />
          )}
          {editing === "line" && <LineForm line={l} onDone={done} onCancel={() => setEditing(null)} />}
          {editing !== "new" && editing !== "line" && (
            <div className="mt-4 flex flex-wrap gap-3">
              <button className="btn btn-quiet" onClick={() => setEditing("new")}>
                Add payment
              </button>
              <button className="btn btn-quiet" onClick={() => setEditing("line")}>
                Edit costs and due date
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

const describe = (p: Payment) =>
  p.status === "Paid"
    ? p.paidOn.value
      ? `paid ${formatDay(p.paidOn.value)}`
      : "paid"
    : p.due.value
      ? `due ${formatDay(p.due.value)}`
      : "due, no date yet";

/** Shown when "Amount Paid to Date" in the sheet disagrees with the payments. */
function SheetMismatch({ line: l, onNotice }: { line: Line; onNotice: Notify }) {
  const [busy, start] = useTransition();
  if ((l.sheetPaid.value ?? 0) === l.paid) return null;
  return (
    <div className="mb-5 border-l-4 border-gold bg-white p-3 text-sm">
      <p>
        Your sheet&apos;s &quot;Amount Paid to Date&quot; says <strong>{money(l.sheetPaid.value ?? 0)}</strong>, but the
        payments here add up to <strong>{money(l.paid)}</strong>.
      </p>
      {l.sheetPaid.formula ? (
        <p className="mt-1">That cell holds a formula, so the site won&apos;t change it. You can edit it in the sheet.</p>
      ) : (
        <button
          className="btn btn-quiet mt-2"
          disabled={busy}
          onClick={() =>
            start(async () => {
              const r = await settle(saveLine(l.id, [{ field: "sheetPaid", from: l.sheetPaid.exact, to: l.paid }]));
              onNotice(
                r.ok
                  ? { tone: r.warning ? "bad" : "ok", text: r.warning ?? "Sheet updated" }
                  : { tone: "bad", text: conflictText(r) || r.message },
              );
            })
          }
        >
          Change the sheet to {money(l.paid)}
        </button>
      )}
    </div>
  );
}
