"use client";
import Link from "next/link";
import { ArrowRight, ClipboardList, RotateCcw, Trophy } from "lucide-react";
import { Empty, ErrorNote, PageTitle, Spinner, StatusPill, pct, usePortal, useStudentData, type Paged } from "@/components/site/portal";

interface Series { id: number; title: string; description: string; category: string; validity_days: number; is_active: boolean }
interface Score { id: number; test_series_id: number | null; score: number; total_marks: number }

export default function TestsPage() {
  const { base } = usePortal();
  const series = useStudentData<Paged<Series>>("/test-series?per_page=100");
  const scores = useStudentData<Paged<Score>>("/scores?per_page=100");

  if (series.error) return <ErrorNote message={series.error} />;
  if (!series.data) return <Spinner />;

  // Best % per test series from the student's attempts.
  const best = new Map<number, number>();
  const attempts = new Map<number, number>();
  for (const s of scores.data?.items || []) {
    if (s.test_series_id == null) continue;
    best.set(s.test_series_id, Math.max(best.get(s.test_series_id) ?? 0, pct(s.score, s.total_marks)));
    attempts.set(s.test_series_id, (attempts.get(s.test_series_id) ?? 0) + 1);
  }
  const list = series.data.items.filter((s) => s.is_active !== false);

  return (
    <div>
      <PageTitle title="Tests" subtitle="Practise with mock tests. You get your score the moment you submit." icon={ClipboardList} />
      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white"><Empty icon={ClipboardList} title="No tests yet" text="Your institute hasn't published any tests." /></div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((t) => {
            const b = best.get(t.id);
            const n = attempts.get(t.id) ?? 0;
            return (
              <article key={t.id} className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm tap transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: "color-mix(in srgb, var(--site) 12%, white)", color: "var(--site)" }}>
                    <ClipboardList size={20} aria-hidden />
                  </span>
                  {b !== undefined ? <StatusPill tone={b >= 60 ? "good" : "warn"} icon={Trophy}>Best {b}%</StatusPill> : <StatusPill tone="muted">Not attempted</StatusPill>}
                </div>
                <h2 className="mt-4 font-semibold leading-snug">{t.title}</h2>
                {t.category && <p className="mt-0.5 text-xs font-medium uppercase tracking-wide text-slate-400">{t.category}</p>}
                {t.description && <p className="mt-2 line-clamp-2 text-sm text-slate-500">{t.description}</p>}
                <div className="mt-auto flex items-center justify-between pt-5">
                  <span className="text-xs text-slate-500">{n ? `${n} attempt${n === 1 ? "" : "s"}` : ""}</span>
                  <Link href={`${base}/tests/${t.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110" style={{ background: "var(--site)" }}>
                    {n ? <><RotateCcw size={14} aria-hidden /> Retake</> : <>Start <ArrowRight size={14} aria-hidden /></>}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
