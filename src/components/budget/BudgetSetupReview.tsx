"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { runBudgetSetup } from "@/app/actions";
import type { BudgetPlan } from "@/lib/budget/setup";
import { money } from "@/lib/money";
import { useReady } from "../useReady";

export function BudgetSetupReview({ plan }: { plan: BudgetPlan }) {
  const ready = useReady();
  const confirm = plan.newLines.filter((l) => l.confirmPaid !== null);
  const review = plan.links.filter((l) => l.kind !== "exact");
  const imports = plan.newLines.filter((l) => l.payments.length);
  const [paid, setPaid] = useState<Record<number, boolean>>({});
  const [links, setLinks] = useState<Record<number, string>>(() =>
    Object.fromEntries(review.map((l) => [l.row, l.lineRow === null ? "none" : String(l.lineRow)])),
  );
  const [message, setMessage] = useState("");
  const [busy, start] = useTransition();
  const undecided = confirm.filter((l) => paid[l.row] === undefined).length;

  if (plan.problems.length) {
    return (
      <div role="alert">
        <h1 className="font-display text-4xl font-semibold text-burgundy">The budget isn&apos;t ready</h1>
        <ul className="mt-4 list-disc space-y-1 pl-5">
          {plan.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <p className="mt-4">Fix this in the sheet, then reload. The site hasn&apos;t changed anything.</p>
      </div>
    );
  }
  if (plan.done) {
    return (
      <div>
        <h1 className="font-display text-4xl font-semibold text-emerald">Budget setup is complete</h1>
        <p className="mt-2">Every category and vendor is linked.</p>
        <Link href="/budget" className="btn btn-primary mt-5">
          Go to budget
        </Link>
      </div>
    );
  }

  const submit = () =>
    start(async () => {
      const result = await runBudgetSetup(
        { paid, links: Object.fromEntries(Object.entries(links).map(([r, v]) => [r, v === "none" ? null : Number(v)])) },
        plan.fingerprint,
      ).catch(() => ({ ok: false as const, message: "That didn't go through. Reload to check before retrying." }));
      setMessage(result.ok ? ("warning" in result && result.warning) || "" : result.message);
    });

  return (
    <fieldset disabled={!ready} className="min-w-0 max-w-3xl">
      <h1 className="font-display text-4xl font-semibold text-emerald">Review budget setup</h1>
      <p className="mt-2">Nothing changes until you press the button. Your existing amounts and formulas stay as they are.</p>

      <h2 className="mt-8 font-display text-2xl font-semibold">What will be added</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {plan.newTabs.length > 0 && <li>New tabs: {plan.newTabs.join(", ")}</li>}
        {plan.newColumns.map((c) => (
          <li key={c}>New column in {c}</li>
        ))}
        {plan.newLines.length > 0 && <li>Permanent IDs for {plan.newLines.length} budget categories</li>}
        {plan.links.length > 0 && <li>Links for {plan.links.length} vendors</li>}
      </ul>

      {confirm.length > 0 && (
        <>
          <h2 className="mt-8 font-display text-2xl font-semibold">Were these really paid?</h2>
          <p className="mt-1">A formula in your sheet marks them as paid, so the site can&apos;t be sure.</p>
          <ul className="mt-4 divide-y divide-cream-deep border-y border-cream-deep">
            {confirm.map((l) => (
              <li key={l.row} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span>
                  <strong>{l.name}</strong> {money(l.confirmPaid!)}
                </span>
                <fieldset className="flex rounded border border-[#cfc4ab] bg-white">
                  <legend className="sr-only">Was {l.name} paid?</legend>
                  {[true, false].map((v) => (
                    <label
                      key={String(v)}
                      className="flex min-h-10 items-center px-4 text-sm has-checked:bg-emerald has-checked:font-semibold has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-gold"
                    >
                      <input
                        type="radio"
                        className="sr-only"
                        name={`paid-${l.row}`}
                        checked={paid[l.row] === v}
                        onChange={() => setPaid({ ...paid, [l.row]: v })}
                      />
                      {v ? "Paid" : "Not yet"}
                    </label>
                  ))}
                </fieldset>
              </li>
            ))}
          </ul>
        </>
      )}

      {imports.length > 0 && (
        <>
          <h2 className="mt-8 font-display text-2xl font-semibold">Payments to record</h2>
          <p className="mt-1">These come from your deposit and paid columns.</p>
          <table className="mt-3 w-full text-left">
            <thead className="border-b border-gold text-sm">
              <tr>
                <th className="py-2 pr-3 font-semibold">Category</th>
                <th className="py-2 pr-3 font-semibold">Payment</th>
                <th className="py-2 pr-3 text-right font-semibold">Amount</th>
                <th className="py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-deep">
              {imports.flatMap((l) =>
                l.payments.map((p, i) => (
                  <tr key={`${l.row}-${i}`}>
                    <td className="py-2 pr-3">{l.name}</td>
                    <td className="py-2 pr-3">{p.type}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{money(p.amount)}</td>
                    <td className="py-2">
                      {l.confirmPaid === null ? p.status : paid[l.row] === undefined ? "?" : paid[l.row] ? "Paid" : "Due"}
                    </td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </>
      )}

      {review.length > 0 && (
        <>
          <h2 className="mt-8 font-display text-2xl font-semibold">Vendors to check</h2>
          <p className="mt-1">Their category isn&apos;t written the same way in both tabs.</p>
          <ul className="mt-4 divide-y divide-cream-deep border-y border-cream-deep">
            {review.map((l) => (
              <li key={l.row} className="grid items-center gap-2 py-3 sm:grid-cols-2 sm:gap-6">
                <div>
                  <span className="font-semibold">{l.vendor}</span>
                  <span className="block text-sm text-ink-soft">{l.category || "No category"}</span>
                </div>
                <select
                  className="field"
                  aria-label={`Budget category for ${l.vendor}`}
                  value={links[l.row]}
                  onChange={(e) => setLinks({ ...links, [l.row]: e.target.value })}
                >
                  <option value="none">Not in the budget</option>
                  {plan.lines.map((x) => (
                    <option key={x.row} value={x.row}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </>
      )}

      {message && (
        <p role="alert" className="mt-6 bg-burgundy-wash p-3 text-burgundy">
          {message}
        </p>
      )}
      <button className="btn btn-primary mt-8" disabled={busy || undecided > 0} onClick={submit}>
        {busy ? "Setting up…" : "Set up my budget"}
      </button>
      {undecided > 0 && (
        <p className="mt-2 text-sm text-ink-soft">Choose Paid or Not yet for {undecided} more.</p>
      )}
    </fieldset>
  );
}
