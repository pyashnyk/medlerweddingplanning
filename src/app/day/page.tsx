import { redirect } from "next/navigation";
import { DayView } from "@/components/day/DayView";
import { ReadFailed } from "@/components/ReadFailed";
import { requireViewer } from "@/lib/access";
import { loadDay, timeZone } from "@/lib/day/load";

export const metadata = { title: "Today" };

export default async function DayPage() {
  await requireViewer();
  const day = await loadDay();
  if (day.status === "error") {
    return (
      <main className="p-4">
        <ReadFailed message={day.message} />
      </main>
    );
  }
  if (day.status !== "ready") redirect("/wedding-day");
  return <DayView day={day} timeZone={timeZone()} loadedAt={new Date().toISOString()} />;
}
