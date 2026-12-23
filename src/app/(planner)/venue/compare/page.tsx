import { redirect } from "next/navigation";
import { ReadFailed } from "@/components/ReadFailed";
import { Compare } from "@/components/venue/Compare";
import { requireViewer } from "@/lib/access";
import { loadVenue } from "@/lib/venue/load";

export const metadata = { title: "Compare layouts" };

export default async function ComparePage() {
  await requireViewer();
  const v = await loadVenue();
  if (v.status === "error") return <ReadFailed message={v.message} />;
  if (v.status !== "ready" || v.layouts.length < 2) redirect("/venue");
  return <Compare layouts={v.layouts} rooms={v.rooms} guests={v.guests} />;
}
