"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, ClipboardCheck, ClipboardList, ExternalLink, Loader2, MessageSquare, Video } from "lucide-react";
import { studentFetch } from "@/lib/site";
import { BrandButton, Empty, ErrorNote, PageTitle, Spinner, StatusPill, Tabs, daysUntil, fmtDate, inputCls, pct, usePortal, useStudentData, youtubeId } from "@/components/site/portal";

interface VideoA { id: number; title: string; description: string; video_url: string; due_date: string | null; my_submission: { status: string; marks: number | null; feedback: string; text: string; submitted_at: string } | null }
interface TestA { id: number; title: string; due_date: string | null; test_series_id: number | null; my_result: { status: string; score: number; total_marks: number } | null }
interface Data { video_assignments: VideoA[]; test_assignments: TestA[] }

function Due({ date, done }: { date: string | null; done: boolean }) {
  if (done) return null;
  const d = daysUntil(date);
  if (d === null) return <StatusPill tone="muted">No due date</StatusPill>;
  if (d < 0) return <StatusPill tone="bad">Overdue · {fmtDate(date)}</StatusPill>;
  if (d <= 2) return <StatusPill tone="warn">{d === 0 ? "Due today" : `Due in ${d} day${d === 1 ? "" : "s"}`}</StatusPill>;
  return <StatusPill tone="muted">Due {fmtDate(date)}</StatusPill>;
}

function VideoCard({ a, onDone }: { a: VideoA; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const yt = youtubeId(a.video_url);
  const sub = a.my_submission;

  async function submit() {
    if (!text.trim()) { setErr("Write your answer or paste a link to your work."); return; }
    setBusy(true); setErr(null);
    try {
      await studentFetch(`/assignments/video/${a.id}/submit`, { method: "POST", body: JSON.stringify({ text: text.trim() }) });
      setOpen(false); setText(""); onDone();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not submit."); }
    finally { setBusy(false); }
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600"><Video size={20} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{a.title}</h2>
          {a.description && <p className="mt-1 text-sm text-slate-500">{a.description}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            {sub ? (sub.status === "GRADED" ? <StatusPill tone="good">Graded{sub.marks != null ? ` · ${sub.marks} marks` : ""}</StatusPill> : <StatusPill tone="good">Submitted {fmtDate(sub.submitted_at)}</StatusPill>) : <StatusPill tone="info">To do</StatusPill>}
            <Due date={a.due_date} done={!!sub} />
          </div>
        </div>
      </div>
      {yt ? (
        <div className="mt-4 overflow-hidden rounded-xl bg-black">
          <iframe className="aspect-video w-full" src={`https://www.youtube-nocookie.com/embed/${yt}`} title={a.title} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        </div>
      ) : a.video_url ? (
        <a href={a.video_url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: "var(--site)" }}>Watch video <ExternalLink size={14} aria-hidden /></a>
      ) : null}
      {sub?.feedback && (
        <p className="mt-4 flex gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><MessageSquare size={16} className="mt-0.5 shrink-0" aria-hidden /> <span><b>Teacher&apos;s feedback:</b> {sub.feedback}</span></p>
      )}
      {sub?.text && !open && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-600"><b className="text-slate-800">Your answer:</b> {sub.text}</p>}
      {open ? (
        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Your answer</span>
            <textarea rows={4} className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder="Summarise what you learned, or paste a link to your work." maxLength={4000} />
          </label>
          {err && <ErrorNote message={err} />}
          <div className="flex gap-2">
            <BrandButton type="button" onClick={submit} disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" aria-hidden />} Submit</BrandButton>
            <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => { setOpen(true); setText(sub?.text || ""); }} className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
          {sub ? "Submit again" : "Submit answer"}
        </button>
      )}
    </article>
  );
}

function AssignmentsInner() {
  const { base } = usePortal();
  const initial = useSearchParams().get("tab") === "video" ? "video" : "test";
  const [tab, setTab] = useState<"test" | "video">(initial);
  const { data, error, reload } = useStudentData<Data>("/assignments");
  if (error) return <ErrorNote message={error} />;
  if (!data) return <Spinner />;
  const pendingT = data.test_assignments.filter((a) => !a.my_result).length;
  const pendingV = data.video_assignments.filter((a) => !a.my_submission).length;

  return (
    <div>
      <PageTitle title="Assignments" subtitle="Work set by your teachers. Finish them before the due date." icon={ClipboardCheck} />
      <Tabs value={tab} onChange={setTab} tabs={[{ key: "test", label: "Test assignments", count: pendingT }, { key: "video", label: "Video assignments", count: pendingV }]} />

      {tab === "test" ? (
        data.test_assignments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white"><Empty icon={ClipboardList} title="No test assignments" text="When a teacher assigns a test, it shows up here." /></div>
        ) : (
          <ul className="space-y-3">
            {data.test_assignments.map((a) => {
              const r = a.my_result;
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: "color-mix(in srgb, var(--site) 12%, white)", color: "var(--site)" }}><ClipboardList size={20} aria-hidden /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold">{a.title}</h2>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {r ? <StatusPill tone="good">Completed · {r.score}/{r.total_marks} ({pct(r.score, r.total_marks)}%)</StatusPill> : <StatusPill tone="info">To do</StatusPill>}
                      <Due date={a.due_date} done={!!r} />
                    </div>
                  </div>
                  {a.test_series_id ? (
                    <Link href={`${base}/tests/${a.test_series_id}?assignment=${a.id}`} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110" style={{ background: "var(--site)" }}>
                      {r ? "Retake" : "Start test"} <ArrowRight size={14} aria-hidden />
                    </Link>
                  ) : <span className="text-sm text-slate-500">Test not attached yet</span>}
                </li>
              );
            })}
          </ul>
        )
      ) : data.video_assignments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white"><Empty icon={Video} title="No video assignments" text="When a teacher shares a video task, it shows up here." /></div>
      ) : (
        <div className="space-y-4">{data.video_assignments.map((a) => <VideoCard key={a.id} a={a} onDone={reload} />)}</div>
      )}
    </div>
  );
}

export default function AssignmentsPage() {
  return <Suspense fallback={<Spinner />}><AssignmentsInner /></Suspense>;
}
