import Link from "next/link";
import { requireViewer } from "@/lib/access";
import { siteName } from "@/lib/site";
import { isSample } from "@/lib/store";
import { HeaderVine } from "@/components/ornament/HeaderVine";
import { MainNav } from "@/components/MainNav";
import { SignOut } from "@/components/SignOut";

export default async function PlannerLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  return (
    <>
      <header className="relative overflow-hidden border-b-2 border-gold bg-emerald text-white">
        <HeaderVine />
        <div className="relative mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-1 px-4 py-3 sm:px-6">
          <Link href="/" className="font-display text-2xl font-semibold">
            {siteName()} Planner
          </Link>
          <MainNav />
          {viewer.email && <SignOut />}
        </div>
      </header>
      {isSample() && (
        <p className="border-b border-gold/50 bg-cream-deep px-4 py-2 text-center text-sm">
          <strong>Sample data.</strong> Everything here is made up, and your real sheet isn&apos;t connected.{" "}
          <Link href="/setup" className="font-semibold text-emerald underline underline-offset-2">
            Reset or try setup
          </Link>
        </p>
      )}
      <main className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-6">{children}</main>
    </>
  );
}
