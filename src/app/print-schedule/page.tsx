import { redirect } from "next/navigation";
import { PrintSchedule } from "@/components/day/PrintSchedule";
import { ReadFailed } from "@/components/ReadFailed";
import { requireViewer } from "@/lib/access";
import { loadDay } from "@/lib/day/load";

export const metadata = { title: "Wedding day schedule" };

export default async function PrintPage() {
  await requireViewer();
  const day = await loadDay();
  if (day.status === "error") return <ReadFailed message={day.message} />;
  if (day.status !== "ready") redirect("/wedding-day");
  return <PrintSchedule day={day} />;
}
