"use client";

import { leave } from "@/app/day-actions";

export function SignOut() {
  return (
    <form
      className="ml-auto"
      action={async () => {
        // The phone view keeps an offline copy. Signing out removes it.
        if ("caches" in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k))).catch(() => undefined);
        await leave();
      }}
    >
      <button className="min-h-10 text-sm text-white/85 underline underline-offset-4">Sign out</button>
    </form>
  );
}
