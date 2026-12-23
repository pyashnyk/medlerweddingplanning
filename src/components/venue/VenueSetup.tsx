"use client";

import { useState, useTransition } from "react";
import { startVenue } from "@/app/venue-actions";
import { useReady } from "../useReady";

export function VenueSetup({ guestCount, tabs }: { guestCount: number; tabs: string[] }) {
  const ready = useReady();
  const [message, setMessage] = useState("");
  const [busy, start] = useTransition();
  return (
    <div className="max-w-2xl">
      <h1 className="font-display text-4xl font-semibold text-emerald">Set up your venue</h1>
      <p className="mt-3">Nothing changes until you press the button. The site will add these tabs to your sheet:</p>
      <ul className="mt-3 list-disc space-y-1 pl-5">
        {tabs.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <p className="mt-3">
        It also adds two room sizes to Site Settings. The starting layouts are rough, sized for {guestCount} guests, and
        yours to rearrange. Room sizes are approximate until you enter real measurements.
      </p>
      {message && (
        <p role="alert" className="mt-4 bg-burgundy-wash p-3 text-burgundy">
          {message}
        </p>
      )}
      <button
        className="btn btn-primary mt-6"
        disabled={!ready || busy}
        onClick={() =>
          start(async () => {
            const r = await startVenue().catch(() => ({ ok: false as const, message: "That didn't go through. Reload to check." }));
            if (!r.ok) setMessage(r.message);
          })
        }
      >
        {busy ? "Setting up…" : "Set up venue"}
      </button>
    </div>
  );
}
