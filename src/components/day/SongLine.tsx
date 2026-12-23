import type { DayData, DayEvent } from "@/lib/day/model";

export function SongLine({ day, event }: { day: DayData; event: DayEvent }) {
  const songs = day.music.filter((m) => m.eventId === event.id && m.song);
  if (!songs.length) return null;
  return (
    <p className="break-words text-sm text-emerald">
      Music: {songs.map((m) => [m.song, m.artist].filter(Boolean).join(", ")).join("; ")}
    </p>
  );
}
