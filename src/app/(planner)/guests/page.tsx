import Link from "next/link";
import { GuestList } from "@/components/GuestList";
import { ReadFailed } from "@/components/ReadFailed";
import { requireViewer } from "@/lib/access";
import { GUEST_TAB, HOUSEHOLD_TAB, isSetUp, readGuestData, SETTINGS_TAB } from "@/lib/guests/model";
import { explainReadError } from "@/lib/read-error";
import type { Tab } from "@/lib/sheet/types";
import { getGateway } from "@/lib/store";

export const metadata = { title: "Guests" };

export default async function GuestsPage() {
  await requireViewer();
  let tabs: Map<string, Tab>;
  try {
    tabs = await (await getGateway()).read([GUEST_TAB, HOUSEHOLD_TAB, SETTINGS_TAB]);
  } catch (error) {
    return <ReadFailed message={explainReadError(error)} />;
  }
  if (!isSetUp(tabs)) {
    return (
      <div className="max-w-xl">
        <h1 className="font-display text-4xl font-semibold text-emerald">Your sheet needs a quick setup</h1>
        <p className="mt-3">
          The site adds an ID for each guest and columns for RSVPs and meals. You&apos;ll see every change before
          it&apos;s made.
        </p>
        <Link href="/setup" className="btn btn-primary mt-6">
          Review setup
        </Link>
      </div>
    );
  }
  return <GuestList data={readGuestData(tabs)} />;
}
