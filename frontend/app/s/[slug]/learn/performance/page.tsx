"use client";
import { Award, ClipboardList, Target, TrendingUp, Trophy } from "lucide-react";
import { BrandLink, Empty, ErrorNote, PageTitle, Panel, Spinner, StatusPill, fmtDate, pct, usePortal, useStudentData, type Paged } from "@/components/site/portal";

interface Score { id: number; chapter_test: string; score: number; total_marks: number; created_at: string; test_series_id: number | null }

export default function PerformancePage() {
  const { base } = usePortal();
  const { data, error } = useStudentData<Paged<Score>>("/scores?per_page=100");
  if (error) return <ErrorNote message={error} />;
  if (!data) return <Spinner />;

  const list = data.items;
  if (list.length === 0) {
    return (
      <div>
        <PageTitle title="Performance" subtitle="Your test results and progress over time." icon={TrendingUp} />
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white">
          <Empty icon={Target} title="No results yet" text="Take a test and your scores will appear here." action={<BrandLink href={`${base}/tests`}>Go to tests</BrandLink>} />
        </div>
      </div>
    );
  }

  const percents = list.map((s) => pct(s.score, s.total_marks));
  const avg = Math.round(percents.reduce((a, b) => a + b, 0) / percents.length);
  const best = Math.max(...percents);
  const latest = percents[0];

  // Best result per test, as a ranked bar list (magnitude by category).
  const byTest = new Map<string, { name: string; best: number; attempts: number }>();
  for (const s of list) {
    const key = String(s.test_series_id ?? s.chapter_test);
    const cur = byTest.get(key) ?? { name: s.chapter_test || "Test", best: 0, attempts: 0 };
    cur.best = Math.max(cur.best, pct(s.score, s.total_marks));
    cur.attempts += 1;
    byTest.set(key, cur);
  }
  const tests = Array.from(byTest.values()).sort((a, b) => b.best - a.best);

  const tiles = [
    { label: "Tests taken", value: String(list.length), icon: ClipboardList },
    { label: "Average score", value: `${avg}%`, icon: Target },
    { label: "Best score", value: `${best}%`, icon: Trophy },
    { label: "Latest score", value: `${latest}%`, icon: Award },
  ];

  return (
    <div className="space-y-6">
      <PageTitle title="Performance" subtitle="Your test results and progress over time." icon={TrendingUp} />

      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map((t) => {
          const Icon = t.icon;
          return (
            <div key={t.label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <dt className="flex items-center gap-2 text-sm text-slate-500">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "color-mix(in srgb, var(--site) 12%, white)", color: "var(--site)" }}><Icon size={16} aria-hidden /></span>
                {t.label}
              </dt>
              <dd className="mt-3 text-3xl font-bold tabular-nums">{t.value}</dd>
            </div>
          );
        })}
      </dl>

      <Panel title="Best score by test" icon={Trophy}>
        <ul className="space-y-4">
          {tests.map((t) => (
            <li key={t.name}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate font-medium text-slate-800">{t.name}</span>
                <span className="shrink-0 tabular-nums text-slate-600"><b className="text-slate-900">{t.best}%</b> · {t.attempts} attempt{t.attempts === 1 ? "" : "s"}</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                <div className="viz-bar h-full rounded-full" style={{ width: `${Math.max(t.best, 1)}%`, background: "var(--site)" }} />
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="All attempts" icon={ClipboardList} bodyClass="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="px-5 py-3 font-semibold">Test</th>
              <th className="px-5 py-3 font-semibold">Date</th>
              <th className="px-5 py-3 text-right font-semibold">Marks</th>
              <th className="px-5 py-3 text-right font-semibold">Score</th>
              <th className="px-5 py-3 font-semibold">Result</th>
            </tr>
          </thead>
          <tbody>
            {list.map((s) => {
              const p = pct(s.score, s.total_marks);
              return (
                <tr key={s.id} className="border-b border-slate-50 last:border-0">
                  <td className="px-5 py-3 font-medium">{s.chapter_test || "Test"}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-slate-500">{fmtDate(s.created_at)}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-right tabular-nums">{s.score} / {s.total_marks}</td>
                  <td className="px-5 py-3 text-right font-semibold tabular-nums">{p}%</td>
                  <td className="px-5 py-3">{p >= 75 ? <StatusPill tone="good">Excellent</StatusPill> : p >= 40 ? <StatusPill tone="warn">Pass</StatusPill> : <StatusPill tone="bad">Needs work</StatusPill>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
