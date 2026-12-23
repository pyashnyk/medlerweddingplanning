import Link from "next/link";
import { signOut } from "@/auth";
import { requireViewer } from "@/lib/access";
import { isSample } from "@/lib/store";

const LATER = ["Budget", "Venue", "Wedding day"];

export default async function PlannerLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  return (
    <>
      <header className="bg-emerald text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-1 px-4 py-3 sm:px-6">
          <Link href="/guests" className="font-display text-2xl font-medium">
            {process.env.COUPLE_NAMES || "Our wedding"}
          </Link>
          <nav aria-label="Main" className="order-last flex w-full gap-5 overflow-x-auto text-sm sm:order-none sm:w-auto">
            <Link href="/guests" className="border-b-2 border-gold-light py-2 font-semibold">
              Guests
            </Link>
            {LATER.map((label) => (
              <span key={label} className="whitespace-nowrap py-2 text-white/65" title="Coming in a later step">
                {label}
              </span>
            ))}
          </nav>
          {viewer.email && (
            <form
              className="ml-auto"
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <button className="min-h-10 text-sm text-white/85 underline underline-offset-4">Sign out</button>
            </form>
          )}
        </div>
      </header>
      {isSample() && (
        <p className="border-b border-gold/50 bg-cream-deep px-4 py-2 text-center text-sm">
          <strong>Sample data.</strong> Everyone here is made up, and your real sheet isn&apos;t connected.{" "}
          <Link href="/setup" className="font-semibold text-emerald underline underline-offset-2">
            Reset or try setup
          </Link>
        </p>
      )}
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-6">{children}</main>
    </>
  );
}
