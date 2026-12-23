import { redirect } from "next/navigation";
import { resetSampleData } from "@/app/actions";
import { ReadFailed } from "@/components/ReadFailed";
import { SetupReview } from "@/components/SetupReview";
import { requireViewer } from "@/lib/access";
import { planSetup, SETUP_TABS, type SetupPlan } from "@/lib/guests/setup";
import { explainReadError } from "@/lib/read-error";
import { getGateway, isSample } from "@/lib/store";

export const metadata = { title: "Setup" };

export default async function SetupPage() {
  await requireViewer();
  let plan: SetupPlan;
  try {
    plan = planSetup(await (await getGateway()).read(SETUP_TABS));
  } catch (error) {
    return <ReadFailed message={explainReadError(error)} />;
  }
  return (
    <>
      <SetupReview key={plan.fingerprint} plan={plan} />
      {isSample() && (
        <section className="mt-12 border-t border-gold/50 pt-6">
          <h2 className="font-display text-2xl font-semibold text-emerald">Sample data</h2>
          <p className="mt-1 text-sm text-ink-soft">Both buttons discard your sample changes and start over.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <form
              action={async () => {
                "use server";
                await resetSampleData("raw");
              }}
            >
              <button className="btn btn-quiet">Try setup from scratch</button>
            </form>
            <form
              action={async () => {
                "use server";
                await resetSampleData("ready");
                redirect("/guests");
              }}
            >
              <button className="btn btn-quiet">Reset to the finished sample</button>
            </form>
          </div>
        </section>
      )}
    </>
  );
}
