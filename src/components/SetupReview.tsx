"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { runSetup } from "@/app/actions";
import type { SetupPlan } from "@/lib/guests/setup";

export function SetupReview({ plan }: { plan: SetupPlan }) {
  const exact = plan.matches.filter((m) => m.kind === "exact");
  const review = plan.matches.filter((m) => m.kind !== "exact");
  const [choices, setChoices] = useState<Record<number, string>>(() =>
    Object.fromEntries(review.map((m) => [m.row, m.householdRow === null ? "" : String(m.householdRow)])),
  );
  const [message, setMessage] = useState("");
  const [busy, start] = useTransition();
  const undecided = review.filter((m) => choices[m.row] === "").length;

  if (plan.problems.length) {
    return (
      <div role="alert">
        <h1 className="font-display text-4xl font-semibold text-burgundy">The sheet isn&apos;t ready</h1>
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
        <h1 className="font-display text-4xl font-semibold text-emerald">Setup is complete</h1>
        <p className="mt-2">Every guest and household has a permanent ID.</p>
        {message && <p role="alert" className="mt-4 text-burgundy">{message}</p>}
        <Link href="/guests" className="btn btn-primary mt-5">
          Go to guests
        </Link>
      </div>
    );
  }

  const additions = [
    plan.newGuestColumns.length && `Individual Guests: new columns ${plan.newGuestColumns.join(", ")}`,
    plan.newHouseholdColumns.length && `Guests by Household: new column ${plan.newHouseholdColumns.join(", ")}`,
    plan.newTabs.length && `New tabs: ${plan.newTabs.join(", ")}`,
    plan.guestsNeedingIds && `Permanent IDs for ${plan.guestsNeedingIds} guests`,
    plan.householdsNeedingIds && `Permanent IDs for ${plan.householdsNeedingIds} households`,
  ].filter(Boolean) as string[];

  const submit = () =>
    start(async () => {
      const result = await runSetup(
        Object.fromEntries(review.map((m) => [m.row, choices[m.row] === "none" ? null : Number(choices[m.row])])),
        plan.fingerprint,
      );
      setMessage(result.ok ? (result.warning ?? "") : result.message);
    });

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-4xl font-semibold text-emerald">Review setup</h1>
      <p className="mt-2">Nothing changes until you press the button. Your existing cells stay as they are.</p>

      <h2 className="mt-8 font-display text-2xl font-semibold">What will be added</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {additions.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>

      <h2 className="mt-8 font-display text-2xl font-semibold">Households</h2>
      {exact.length > 0 && <p className="mt-1">{exact.length} guests have the same name in both tabs.</p>}
      {review.length > 0 && (
        <>
          <p className="mt-1">
            Check {review.length === 1 ? "this guest" : `these ${review.length} guests`}, whose names differ or
            weren&apos;t found:
          </p>
          <ul className="mt-4 divide-y divide-cream-deep border-y border-cream-deep">
            {review.map((m) => (
              <li key={m.row} className="grid items-center gap-2 py-3 sm:grid-cols-2 sm:gap-6">
                <div>
                  <span className="font-semibold">{m.guest}</span>
                  <span className="block text-sm text-ink-soft">
                    {m.matchedName ? `Looks like "${m.matchedName}"` : "No similar name found"}
                  </span>
                </div>
                <select
                  className="field"
                  aria-label={`Household for ${m.guest}`}
                  value={choices[m.row]}
                  onChange={(e) => setChoices({ ...choices, [m.row]: e.target.value })}
                >
                  <option value="" disabled>
                    Choose a household
                  </option>
                  <option value="none">No household yet</option>
                  {plan.households.map((h) => (
                    <option key={h.row} value={h.row}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </>
      )}
      {plan.unlisted.length > 0 && (
        <div className="mt-6 border-l-4 border-burgundy bg-white p-4">
          <p className="font-semibold text-burgundy">In a household, but not on the guest list</p>
          <ul className="mt-1">
            {plan.unlisted.map((u) => (
              <li key={u.household + u.name}>
                {u.name} <span className="text-ink-soft">({u.household})</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm">
            They won&apos;t be counted. If they&apos;re invited, add them on the Guests page after setup.
          </p>
        </div>
      )}

      {message && (
        <p role="alert" className="mt-6 bg-burgundy-wash p-3 text-burgundy">
          {message}
        </p>
      )}
      <button className="btn btn-primary mt-8" disabled={busy || undecided > 0} onClick={submit}>
        {busy ? "Setting up…" : "Set up my sheet"}
      </button>
      {undecided > 0 && <p className="mt-2 text-sm text-ink-soft">Choose a household for {undecided} more.</p>}
    </div>
  );
}
