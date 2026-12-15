"use client";
import { CalendarClock, ExternalLink, Radio } from "lucide-react";
import { Empty, ErrorNote, PageTitle, Spinner, StatusPill, toDate, useStudentData, type Paged } from "@/components/site/portal";

interface Seminar { id: number; title: string; description: string; category: string; scheduled_at: string | null; meeting_url: string }

function SeminarCard({ s, past }: { s: Seminar; past?: boolean }) {
  const d = toDate(s.scheduled_at);
  const live = d && Math.abs(d.getTime() - Date.now()) < 60 * 60_000;
  const safe = /^https?:\/\//i.test(s.meeting_url) ? s.meeting_url : "";
  return (
    <article className={`flex gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm ${past ? "opacity-75" : ""}`}>
      <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl text-white shadow-sm" style={{ background: past ? "#94a3b8" : "var(--site)" }}>
        {d ? (
          <>
            <span className="text-[11px] font-semibold uppercase">{d.toLocaleString("en-IN", { month: "short" })}</span>
            <span className="text-2xl font-bold leading-none">{d.getDate()}</span>
          </>
        ) : <CalendarClock size={22} aria-hidden />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {live && !past && <StatusPill tone="bad" icon={Radio}>Live now</StatusPill>}
          {s.category && <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{s.category}</span>}
        </div>
        <h2 className="mt-1 font-semibold">{s.title}</h2>
        {s.description && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{s.description}</p>}
        <p className="mt-2 text-sm text-slate-600">
          {d ? d.toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Time to be announced"}
        </p>
      </div>
      {!past && (
        <div className="self-center">
          {safe ? (
            <a href={safe} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white shadow-sm hover:brightness-110" style={{ background: "var(--site)" }}>
              Join <ExternalLink size={14} aria-hidden />
            </a>
          ) : <span className="hidden text-xs text-slate-500 sm:block">Link will be shared<br />before class</span>}
        </div>
      )}
    </article>
  );
}

export default function LivePage() {
  const { data, error } = useStudentData<Paged<Seminar>>("/seminars?per_page=100");
  if (error) return <ErrorNote message={error} />;
  if (!data) return <Spinner />;
  const now = Date.now();
  const time = (s: Seminar) => toDate(s.scheduled_at)?.getTime() ?? Infinity;
  const upcoming = data.items.filter((s) => time(s) > now - 2 * 3600_000).sort((a, b) => time(a) - time(b));
  const past = data.items.filter((s) => time(s) <= now - 2 * 3600_000).sort((a, b) => time(b) - time(a));

  return (
    <div className="space-y-8">
      <PageTitle title="Live classes" subtitle="Seminars and live sessions from your institute." icon={CalendarClock} />
      <section aria-labelledby="up">
        <h2 id="up" className="mb-3 text-lg font-bold">Upcoming</h2>
        {upcoming.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white"><Empty icon={CalendarClock} title="No live classes scheduled" text="New sessions will show up here." /></div>
        ) : <div className="space-y-3">{upcoming.map((s) => <SeminarCard key={s.id} s={s} />)}</div>}
      </section>
      {past.length > 0 && (
        <section aria-labelledby="past">
          <h2 id="past" className="mb-3 text-lg font-bold">Past sessions</h2>
          <div className="space-y-3">{past.map((s) => <SeminarCard key={s.id} s={s} past />)}</div>
        </section>
      )}
    </div>
  );
}
