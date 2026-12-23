import { redirect } from "next/navigation";
import { GlassWindow } from "@/components/ornament/GlassWindow";
import { auth, signIn } from "@/auth";
import { isAllowed, readConfig } from "@/lib/config";
import { siteName } from "@/lib/site";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const config = readConfig(process.env);
  const { error } = await searchParams;
  if (!config.errors.length) {
    if (!config.loginReady) redirect("/guests");
    const session = await auth();
    if (isAllowed(config, session?.user?.email)) redirect("/guests");
  }

  return (
    <main className="grid min-h-dvh grid-rows-[24rem_1fr] bg-cream lg:grid-cols-[2fr_3fr] lg:grid-rows-1">
      <GlassWindow className="h-full w-full lg:h-dvh" />
      <div className="w-full max-w-2xl px-6 py-10 sm:px-10 lg:self-center lg:px-20">
        <h1 className="font-display text-4xl font-semibold text-emerald">{siteName()} Planner</h1>
        {config.errors.length > 0 ? (
          <div className="mt-6" role="alert">
            <p className="font-semibold text-burgundy">The site is locked until its settings are fixed.</p>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">
              {config.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        ) : (
          <>
            {error && (
              <p role="alert" className="mt-6 bg-burgundy-wash p-3 text-sm text-burgundy">
                {error === "AccessDenied"
                  ? "That Google account isn't on the list for this site. Try the other one."
                  : "Sign-in didn't finish. Please try again."}
              </p>
            )}
            <p className="mt-6 text-ink-soft">This site is private. Sign in with an invited Google account.</p>
            <form
              className="mt-6"
              action={async () => {
                "use server";
                await signIn("google", { redirectTo: "/guests" });
              }}
            >
              <button className="btn btn-primary w-full sm:max-w-sm">Sign in with Google</button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
