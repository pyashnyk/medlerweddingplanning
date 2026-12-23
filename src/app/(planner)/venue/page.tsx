import Link from "next/link";
import { ReadFailed } from "@/components/ReadFailed";
import { VenueHome } from "@/components/venue/VenueHome";
import { VenueSetup } from "@/components/venue/VenueSetup";
import { requireViewer } from "@/lib/access";
import { loadVenue } from "@/lib/venue/load";
import { INDEX_TAB, STARTERS } from "@/lib/venue/store";

export const metadata = { title: "Venue" };

export default async function VenuePage() {
  await requireViewer();
  const v = await loadVenue();
  if (v.status === "error") return <ReadFailed message={v.message} />;
  if (v.status === "guests-first") {
    return (
      <div className="max-w-xl">
        <h1 className="font-display text-4xl font-semibold text-emerald">Set up your guests first</h1>
        <p className="mt-3">Seating uses each guest&apos;s permanent ID, so that comes before the floor plan.</p>
        <Link href="/setup" className="btn btn-primary mt-6">
          Review setup
        </Link>
      </div>
    );
  }
  if (v.status === "new") {
    return <VenueSetup guestCount={v.guestCount} tabs={[INDEX_TAB, ...STARTERS.map((s) => `Layout - ${s.name}`)]} />;
  }
  return <VenueHome layouts={v.layouts} rooms={v.rooms} guests={v.guests} issues={v.issues} />;
}
