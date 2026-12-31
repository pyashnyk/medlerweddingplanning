import Link from "next/link";
import { DaySetup } from "@/components/day/DaySetup";
import { Planner } from "@/components/day/Planner";
import { ReadFailed } from "@/components/ReadFailed";
import { requireViewer } from "@/lib/access";
import { loadDay } from "@/lib/day/load";
import { DAY_TABS } from "@/lib/day/model";

export const metadata = { title: "Schedule and Logistics" };

export default async function WeddingDayPage() {
  await requireViewer();
  const day = await loadDay();
  if (day.status === "error") return <ReadFailed message={day.message} />;
  if (day.status === "guests-first") {
    return (
      <div className="max-w-xl">
        <h1 className="font-display text-4xl font-semibold text-emerald">Set up your guests first</h1>
        <p className="mt-3">That step adds the settings and change log this page uses.</p>
        <Link href="/setup" className="btn btn-primary mt-6">
          Review setup
        </Link>
      </div>
    );
  }
  if (day.status === "new") return <DaySetup tabs={DAY_TABS} date={day.date} place={day.place} />;
  return <Planner day={day} />;
}
