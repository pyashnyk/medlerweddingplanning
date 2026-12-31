import Link from "next/link";
import { heading } from "@/components/budget/heading";
import { Figure, Panel, SplitBar } from "@/components/dashboard/parts";
import { TaskList } from "@/components/dashboard/TaskList";
import { ReadFailed } from "@/components/ReadFailed";
import { RefreshOnReturn } from "@/components/RefreshOnReturn";
import { RoomPlan } from "@/components/venue/RoomPlan";
import { requireViewer } from "@/lib/access";
import { MAIN_CATEGORY, toBills } from "@/lib/budget/model";
import { readDashboard, type Dashboard } from "@/lib/dashboard/read";
import { findTasks } from "@/lib/dashboard/tasks";
import { formatDay, today } from "@/lib/dates";
import { clock } from "@/lib/day/clock";
import { timeZone } from "@/lib/day/load";
import { totals } from "@/lib/guests/model";
import { money } from "@/lib/money";
import { explainReadError } from "@/lib/read-error";
import { getGateway } from "@/lib/store";
import { formatTime } from "@/lib/times";
import { stats } from "@/lib/venue/model";

export default async function HomePage() {
  await requireViewer();
  let data: Dashboard;
  try {
    data = await readDashboard(await getGateway(), today());
  } catch (error) {
    return <ReadFailed message={explainReadError(error)} />;
  }
  const date = data.day?.info.date;
  const now = date ? clock(timeZone(), date) : null;
  const headline = !now
    ? "Your wedding at a glance"
    : now.isDay
      ? "Today's the day"
      : now.daysLeft > 0
        ? `${now.daysLeft} ${now.daysLeft === 1 ? "day" : "days"} to go`
        : "Congratulations!";

  return (
    <>
      <RefreshOnReturn />
      <div className="grid gap-x-14 gap-y-12 lg:grid-cols-[2fr_3fr] lg:grid-rows-[auto_1fr]">
        <div>
          <h1 className="font-display text-4xl font-semibold text-emerald">{headline}</h1>
          {date && (
            <p className="mt-2">
              {new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long" })}, {formatDay(date)}
            </p>
          )}
          {data.day?.info.place && <p className="text-ink-soft">{data.day.info.place}</p>}
          {data.day && (
            <a href="/day" className={`btn mt-5 ${now?.isDay ? "btn-primary" : "btn-quiet"}`}>
              Open phone view
            </a>
          )}
        </div>
        <section aria-label="To do" className="lg:row-span-2">
          {data.guests || data.budget || data.venue || data.day ? (
            <TaskList tasks={findTasks(data, now && !now.isDay ? now.daysLeft : now ? 0 : null)} />
          ) : (
            <p className="border-l-4 border-gold bg-white p-4">Set up the sections below, and your to-do list will appear here.</p>
          )}
        </section>
        <Guests data={data.guests} />
      </div>

      <div className="mt-14 grid gap-x-14 gap-y-12 lg:grid-cols-5">
        <Budget data={data.budget} />
        <WeddingDay data={data.day} />
        <Venue data={data.venue} />
      </div>
    </>
  );
}

function Guests({ data }: { data: Dashboard["guests"] }) {
  const t = data && totals(data.guests, data.meals);
  return (
    <Panel title="Guests" href="/guests" setup={t ? null : "Add IDs and RSVP columns to your guest list."}>
      {t && (
        <>
          <Figure value={String(t.attending)} label={`attending of ${t.invited} invited`} />
          <SplitBar
            parts={[
              { label: "Attending", n: t.attending, show: String(t.attending), bar: "bg-emerald" },
              { label: "Pending", n: t.pending, show: String(t.pending), bar: "bg-gold-light" },
              { label: "Declined", n: t.declined, show: String(t.declined), bar: "bg-burgundy" },
            ]}
          />
          {t.attending > 0 && (
            <p className="mt-4 text-ink-soft">
              Meals:{" "}
              {[...t.meals.filter((m) => m.count).map((m) => `${m.count} ${m.name.toLowerCase()}`), t.mealMissing && `${t.mealMissing} not chosen`]
                .filter(Boolean)
                .join(", ")}
              {t.dietary > 0 && `. ${t.dietary} with dietary needs`}.
            </p>
          )}
        </>
      )}
    </Panel>
  );
}

function Budget({ data }: { data: Dashboard["budget"] }) {
  const over = data ? data.totals.cost - data.totals.estimated : 0;
  const next = data ? toBills(data.dues).filter((b) => b.when !== "undated").slice(0, 4) : [];
  return (
    <Panel title="Budget" href="/budget" className="lg:col-span-3" setup={data ? null : "Link your vendors and record payments."}>
      {data && (
        <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
          <div>
            <Figure value={money(data.totals.remaining)} label="left to pay" />
            {data.categorized && <p className="text-sm text-ink-soft">{MAIN_CATEGORY} costs only</p>}
            <SplitBar
              parts={[
                { label: "Paid", n: data.totals.paid, show: money(data.totals.paid), bar: "bg-emerald" },
                { label: "Remaining", n: data.totals.remaining, show: money(data.totals.remaining), bar: "bg-gold-light" },
              ]}
            />
            <p className={`mt-3 ${over > 0 ? "text-burgundy" : "text-emerald"}`}>
              {money(Math.abs(over))} {over > 0 ? "over" : "under"} your {money(data.totals.estimated)} budget
            </p>
            {data.totals.tentative > 0 && (
              <p className="mt-1 text-sm text-ink-soft">
                Expected cost is {money(data.totals.quoted)} quoted plus {money(data.totals.tentative)} tentative, for items
                without a quote yet.
              </p>
            )}
          </div>
          <div>
            <h3 className="font-semibold">Next payments</h3>
            {next.length === 0 ? (
              <p className="mt-1 text-ink-soft">None have due dates yet.</p>
            ) : (
              <ul className="mt-1 divide-y divide-cream-deep">
                {next.map((b) => {
                  const due = b.parts.map((p) => p.due).filter(Boolean).sort()[0]!;
                  return (
                    <li key={b.lineId} className="flex items-baseline justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="block break-words">{heading(b.name, b.vendors).title}</span>
                        <span className={`text-sm ${b.when === "overdue" ? "font-semibold text-burgundy" : "text-ink-soft"}`}>
                          {b.when === "overdue" && "Overdue, "}
                          {formatDay(due)}
                        </span>
                      </span>
                      <span className="text-right font-semibold tabular-nums">
                        {money(b.amount)}
                        {b.parts.some((p) => p.tentative) && (
                          <span className="block text-xs font-normal text-ink-soft">tentative</span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}

function WeddingDay({ data }: { data: Dashboard["day"] }) {
  const timed = data?.events.filter((e) => e.start !== null).sort((a, b) => a.start! - b.start!) ?? [];
  const songs = data?.music.filter((m) => m.song).length ?? 0;
  return (
    <Panel title="Wedding day" href="/wedding-day" className="lg:col-span-2" setup={data ? null : "Start a timeline, music list and contacts."}>
      {data && (
        <>
          <ol className="divide-y divide-cream-deep">
            {timed.slice(0, 6).map((e) => (
              <li key={e.id} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3 py-2">
                <span className="font-semibold tabular-nums">{formatTime(e.start!)}</span>
                <span className="min-w-0 break-words">
                  {e.title}
                  <span className="block text-sm text-ink-soft">{[e.location, e.person].filter(Boolean).join(" · ")}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-ink-soft">
            {[
              timed.length > 6 && `${timed.length - 6} more timed`,
              `${timed.length} of ${data.events.length} events have a time`,
              `${songs} of ${data.music.length} songs chosen`,
              `${data.contacts.length} ${data.contacts.length === 1 ? "contact" : "contacts"}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </>
      )}
    </Panel>
  );
}

function Venue({ data }: { data: Dashboard["venue"] }) {
  const layouts = data?.layouts.map((l) => ({ l, s: stats(l.plan, data.guests) })) ?? [];
  // The layout with the most table seats is the one with seating to track.
  const main = [...layouts].sort((a, b) => b.s.tableSeats - a.s.tableSeats)[0];
  return (
    <Panel title="Venue" href="/venue" className="lg:col-span-5" setup={data ? null : "Lay out your rooms and seat guests."}>
      {data && !main && <p className="text-ink-soft">No layouts yet.</p>}
      {data && main && (
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-[3fr_2fr]">
          <Link
            href={`/venue/${main.l.id}`}
            aria-label={`Open the ${main.l.name} layout`}
            className="block self-start overflow-hidden rounded-xl border border-gold/60"
          >
            <RoomPlan
              plan={main.l.plan}
              room={main.l.room}
              size={data.rooms[main.l.room]}
              guests={new Map(data.guests.map((g) => [g.id, g]))}
              title={`${main.l.name} floor plan`}
            />
          </Link>
          <ul className="divide-y divide-cream-deep">
            {layouts.map(({ l, s }) => (
              <li key={l.id} className="py-2">
                <Link href={`/venue/${l.id}`} className="font-semibold text-emerald underline underline-offset-4">
                  {l.name}
                </Link>
                <span className="block text-sm text-ink-soft">
                  {[l.room, s.tableSeats ? `${s.seated} of ${s.tableSeats} seats filled` : s.chairs ? `${s.chairs} chairs` : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
