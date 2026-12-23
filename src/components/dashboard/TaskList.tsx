import Link from "next/link";
import type { Level, Task } from "@/lib/dashboard/tasks";

const GROUPS: { level: Level; title: string; head: string; box: string }[] = [
  { level: "now", title: "Needs you now", head: "text-burgundy", box: "border-burgundy bg-burgundy-wash" },
  { level: "soon", title: "Coming up", head: "", box: "border-gold bg-[#fbf1d9]" },
  { level: "decide", title: "Still to decide", head: "text-emerald", box: "border-emerald/40 bg-white" },
];

export function TaskList({ tasks }: { tasks: Task[] }) {
  if (!tasks.length) {
    return <p className="border-l-4 border-emerald bg-white p-4">Nothing needs you right now.</p>;
  }
  return (
    <div className="space-y-5">
      {GROUPS.map((g) => {
        const items = tasks.filter((t) => t.level === g.level);
        if (!items.length) return null;
        return (
          <div key={g.level}>
            <h3 className={`font-semibold ${g.head}`}>
              {g.title} <span className="font-normal text-ink-soft">({items.length})</span>
            </h3>
            <ul className={`mt-2 divide-y divide-ink/10 border-l-4 ${g.box}`}>
              {items.map((t) => (
                <li key={t.area + t.text}>
                  <Link href={t.href} className="group flex min-h-11 items-center justify-between gap-4 px-4 py-2">
                    <span className="min-w-0">
                      <span className="block break-words font-semibold group-hover:underline group-hover:underline-offset-4">{t.text}</span>
                      {t.detail && <span className="block break-words text-sm text-ink-soft">{t.detail}</span>}
                    </span>
                    <span className="shrink-0 text-sm text-ink-soft">{t.area}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
