"use client";

import { useState, useTransition } from "react";
import { createPayment, savePayment, type PaymentEdit } from "@/app/actions";
import { PAYMENT_TYPES, type Line, type Payment, type PaymentType } from "@/lib/budget/model";
import { parseMoney } from "@/lib/money";
import { conflictText, settle } from "./save";

const FIELD_OF: Record<string, PaymentEdit["field"]> = {
  Type: "type",
  Status: "status",
  Notes: "notes",
  Amount: "amount",
  "Due Date": "due",
  "Paid Date": "paidOn",
};

export function PaymentForm({
  line,
  payment,
  today,
  onDone,
  onCancel,
}: {
  line: Line;
  payment?: Payment;
  today: string;
  onDone: (text: string) => void;
  onCancel: () => void;
}) {
  const [original] = useState(() => ({
    type: payment?.type ?? (line.payments.length ? "Payment" : "Deposit"),
    amount: payment ? payment.amount.value!.toFixed(2) : "",
    status: (payment?.status ?? "Due") as "Due" | "Paid",
    due: payment?.due.value ?? "",
    paidOn: payment?.paidOn.value ?? "",
    notes: payment?.notes ?? "",
  }));
  const [from, setFrom] = useState<Record<string, string>>(() => ({
    type: payment?.type ?? "",
    amount: payment?.amount.exact ?? "",
    status: payment?.statusExact ?? "",
    due: payment?.due.exact ?? "",
    paidOn: payment?.paidOn.exact ?? "",
    notes: payment?.notes ?? "",
  }));
  const [v, setV] = useState(original);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  const send = (edits: PaymentEdit[], text: string) =>
    start(async () => {
      const r = await settle(savePayment(payment!.id, edits));
      if (r.ok) return onDone(r.warning ?? text);
      if (r.reason === "conflict") {
        setFrom((f) => ({ ...f, ...Object.fromEntries(r.conflicts.map((c) => [FIELD_OF[c.column]!, c.theirsExact])) }));
        return setError(`${conflictText(r)} Save again to replace it with yours.`);
      }
      setError(r.message);
    });

  const submit = () => {
    const amount = parseMoney(v.amount);
    if (!amount) return setError("Enter an amount like 1250 or 1,250.50.");
    if (!payment) {
      return start(async () => {
        const r = await settle(
          createPayment({
            lineId: line.id,
            type: v.type as PaymentType,
            amount,
            status: v.status,
            due: v.due || null,
            paidOn: v.status === "Paid" ? v.paidOn || null : null,
            notes: v.notes.trim(),
          }),
        );
        if (r.ok) onDone(r.warning ?? "Payment added");
        else setError(r.message);
      });
    }
    const edits: PaymentEdit[] = [];
    if (v.type !== original.type) edits.push({ field: "type", from: from.type!, to: v.type as PaymentType });
    if (v.amount !== original.amount) edits.push({ field: "amount", from: from.amount!, to: amount });
    if (v.status !== original.status) edits.push({ field: "status", from: from.status!, to: v.status });
    if (v.due !== original.due) edits.push({ field: "due", from: from.due!, to: v.due || null });
    const paidOn = v.status === "Paid" ? v.paidOn : "";
    if (paidOn !== original.paidOn) edits.push({ field: "paidOn", from: from.paidOn!, to: paidOn || null });
    if (v.notes !== original.notes) edits.push({ field: "notes", from: from.notes!, to: v.notes.trim() });
    if (!edits.length) return onCancel();
    send(edits, "Saved");
  };

  return (
    <form
      className="mt-2 grid gap-4 rounded-xl border border-gold/60 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label className="text-sm font-semibold">
        Amount
        <input
          className="field mt-1 font-normal"
          inputMode="decimal"
          required
          value={v.amount}
          onChange={(e) => setV({ ...v, amount: e.target.value })}
        />
      </label>
      <label className="text-sm font-semibold">
        Type
        <select className="field mt-1 font-normal" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}>
          {!(PAYMENT_TYPES as readonly string[]).includes(v.type) && <option>{v.type}</option>}
          {PAYMENT_TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label className="text-sm font-semibold">
        Status
        <select
          className="field mt-1 font-normal"
          value={v.status}
          onChange={(e) => {
            const status = e.target.value as "Due" | "Paid";
            setV({ ...v, status, paidOn: status === "Paid" ? v.paidOn || today : v.paidOn });
          }}
        >
          <option>Due</option>
          <option>Paid</option>
        </select>
      </label>
      <label className="text-sm font-semibold">
        Due date
        <input
          type="date"
          className="field mt-1 font-normal"
          value={v.due}
          onChange={(e) => setV({ ...v, due: e.target.value })}
        />
      </label>
      {v.status === "Paid" && (
        <label className="text-sm font-semibold">
          Date paid
          <input
            type="date"
            className="field mt-1 font-normal"
            value={v.paidOn}
            onChange={(e) => setV({ ...v, paidOn: e.target.value })}
          />
        </label>
      )}
      <label className="text-sm font-semibold sm:col-span-2">
        Notes
        <input
          className="field mt-1 font-normal"
          maxLength={500}
          value={v.notes}
          onChange={(e) => setV({ ...v, notes: e.target.value })}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-burgundy sm:col-span-full">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-full">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Saving…" : payment ? "Save" : "Add payment"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Cancel
        </button>
        {payment &&
          (removing ? (
            <span className="flex flex-wrap items-center gap-3 text-sm sm:ml-auto">
              It stays in the Payments tab, marked Removed.
              <button
                type="button"
                className="btn border-burgundy bg-burgundy text-white"
                disabled={busy}
                onClick={() => send([{ field: "status", from: from.status!, to: "Removed" }], "Payment removed")}
              >
                Remove
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="min-h-10 text-sm text-burgundy underline underline-offset-4 sm:ml-auto"
              onClick={() => setRemoving(true)}
            >
              Remove payment
            </button>
          ))}
      </div>
    </form>
  );
}
