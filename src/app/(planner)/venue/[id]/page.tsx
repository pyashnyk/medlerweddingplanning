import { redirect } from "next/navigation";
import { ReadFailed } from "@/components/ReadFailed";
import { Editor } from "@/components/venue/Editor";
import { requireViewer } from "@/lib/access";
import { loadVenue } from "@/lib/venue/load";

export const metadata = { title: "Floor plan" };

export default async function LayoutPage({ params }: { params: Promise<{ id: string }> }) {
  await requireViewer();
  const { id } = await params;
  const v = await loadVenue();
  if (v.status === "error") return <ReadFailed message={v.message} />;
  const layout = v.status === "ready" ? v.layouts.find((l) => l.id === id) : undefined;
  if (v.status !== "ready" || !layout) redirect("/venue");
  return <Editor key={layout.id} layout={layout} size={v.rooms[layout.room]} guests={v.guests} />;
}
