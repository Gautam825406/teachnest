"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, ClipboardList, Clock, Flag, Loader2, RotateCcw, Trophy } from "lucide-react";
import { studentFetch } from "@/lib/site";
import { BrandButton, BrandLink, Empty, ErrorNote, Panel, Spinner, pct, usePortal, useStudentData } from "@/components/site/portal";

interface Question { id: number; question: string; options: string[]; marks: number }
interface Detail { id: number; title: string; description: string; questions: Question[] }
interface Result { score: number; total_marks: number; correct: number; total_questions: number }

const LETTERS = ["A", "B", "C", "D"];

function elapsed(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function TakeTest() {
  const { base } = usePortal();
  const { id } = useParams<{ id: string }>();
  const assignment = useSearchParams().get("assignment");
  const { data, error } = useStudentData<Detail>(`/test-series/${id}`);
  const [started, setStarted] = useState(false);
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [flagged, setFlagged] = useState<Set<number>>(new Set());
  const [seconds, setSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!started || result) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [started, result]);

  // Warn before leaving a test in progress.
  useEffect(() => {
    if (!started || result) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [started, result]);

  if (error) return <ErrorNote message={error} />;
  if (!data) return <Spinner />;

  const qs = data.questions;
  const totalMarks = qs.reduce((n, q) => n + q.marks, 0);
  const answeredCount = Object.keys(answers).length;

  async function submit() {
    const missing = qs.length - answeredCount;
    if (missing > 0 && !window.confirm(`You have ${missing} unanswered question${missing === 1 ? "" : "s"}. Submit anyway?`)) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await studentFetch<Result>(`/test-series/${id}/attempt`, {
        method: "POST",
        body: JSON.stringify({ answers: Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, v])) }),
      });
      if (assignment) await studentFetch(`/assignments/test/${assignment}/submit`, { method: "POST" }).catch(() => {});
      setResult(res);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : "Could not submit. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function restart() {
    setAnswers({});
    setFlagged(new Set());
    setCurrent(0);
    setSeconds(0);
    setResult(null);
    setStarted(true);
  }

  const back = (
    <Link href={assignment ? `${base}/assignments` : `${base}/tests`} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
      <ArrowLeft size={16} aria-hidden /> {assignment ? "Assignments" : "All tests"}
    </Link>
  );

  if (qs.length === 0) {
    return <div>{back}<div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white"><Empty icon={ClipboardList} title="This test has no questions yet" text="Please check back later." /></div></div>;
  }

  /* ---------- Result ---------- */
  if (result) {
    const p = pct(result.score, result.total_marks);
    const tone = p >= 75 ? { msg: "Excellent work!", color: "#0aac23" } : p >= 40 ? { msg: "Good effort — keep practising!", color: "#d99a06" } : { msg: "Don't give up — review and try again.", color: "#dc3c3d" };
    const r = 54;
    const c = 2 * Math.PI * r;
    return (
      <div className="mx-auto max-w-2xl">
        {back}
        <Panel className="mt-4 overflow-hidden" bodyClass="p-0">
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-500">{data.title}</p>
            <div className="relative mx-auto mt-5 h-36 w-36">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
                <circle cx="60" cy="60" r={r} fill="none" stroke="#eef0f4" strokeWidth="10" />
                <circle cx="60" cy="60" r={r} fill="none" stroke="var(--site)" strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)} style={{ transition: "stroke-dashoffset 900ms ease" }} />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-3xl font-bold tabular-nums">{p}%</span>
                <span className="text-xs text-slate-500">score</span>
              </div>
            </div>
            <h1 className="mt-4 flex items-center justify-center gap-2 text-xl font-bold"><Trophy size={20} style={{ color: tone.color }} aria-hidden /> {tone.msg}</h1>
            {assignment && <p className="mt-1 text-sm text-emerald-700">Your assignment has been submitted with this score.</p>}
          </div>
          <dl className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 text-center">
            <div className="p-4"><dt className="text-xs text-slate-500">Marks</dt><dd className="mt-1 text-lg font-bold tabular-nums">{result.score} / {result.total_marks}</dd></div>
            <div className="p-4"><dt className="text-xs text-slate-500">Correct</dt><dd className="mt-1 text-lg font-bold tabular-nums">{result.correct} / {result.total_questions}</dd></div>
            <div className="p-4"><dt className="text-xs text-slate-500">Time</dt><dd className="mt-1 text-lg font-bold tabular-nums">{elapsed(seconds)}</dd></div>
          </dl>
        </Panel>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <BrandButton type="button" onClick={restart}><RotateCcw size={15} aria-hidden /> Retake test</BrandButton>
          <BrandLink href={`${base}/performance`} variant="soft">View performance</BrandLink>
        </div>
      </div>
    );
  }

  /* ---------- Intro ---------- */
  if (!started) {
    return (
      <div className="mx-auto max-w-2xl">
        {back}
        <Panel className="mt-4" bodyClass="p-8">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-sm" style={{ background: "var(--site)" }}><ClipboardList size={26} aria-hidden /></span>
          <h1 className="mt-5 text-2xl font-bold">{data.title}</h1>
          {data.description && <p className="mt-2 text-slate-600">{data.description}</p>}
          <dl className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 p-4"><dt className="text-xs text-slate-500">Questions</dt><dd className="text-xl font-bold">{qs.length}</dd></div>
            <div className="rounded-xl bg-slate-50 p-4"><dt className="text-xs text-slate-500">Total marks</dt><dd className="text-xl font-bold">{totalMarks}</dd></div>
          </dl>
          <ul className="mt-6 space-y-2 text-sm text-slate-600">
            <li className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /> Move freely between questions and change answers before submitting.</li>
            <li className="flex gap-2"><Flag size={16} className="mt-0.5 shrink-0 text-amber-600" aria-hidden /> Flag questions you want to come back to.</li>
            <li className="flex gap-2"><Clock size={16} className="mt-0.5 shrink-0 text-slate-500" aria-hidden /> There&apos;s no time limit — the timer just shows how long you took.</li>
          </ul>
          <BrandButton type="button" className="mt-8 w-full" onClick={() => setStarted(true)}>Start test <ArrowRight size={16} aria-hidden /></BrandButton>
        </Panel>
      </div>
    );
  }

  /* ---------- In progress ---------- */
  const q = qs[current];
  return (
    <div data-test-in-progress>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">{data.title}</h1>
          <p className="text-sm text-slate-500">{answeredCount} of {qs.length} answered</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 font-mono text-sm font-semibold tabular-nums shadow-sm ring-1 ring-slate-200" aria-label={`Time taken ${elapsed(seconds)}`}>
          <Clock size={15} aria-hidden /> {elapsed(seconds)}
        </span>
      </div>
      <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden>
        <div className="h-full rounded-full transition-all" style={{ width: `${(answeredCount / qs.length) * 100}%`, background: "var(--site)" }} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_260px]">
        <Panel bodyClass="p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold" style={{ color: "var(--site)" }}>Question {current + 1} of {qs.length}</p>
            <span className="text-xs text-slate-500">{q.marks} mark{q.marks === 1 ? "" : "s"}</span>
          </div>
          <h2 className="mt-3 whitespace-pre-wrap text-lg font-semibold leading-relaxed">{q.question}</h2>
          <fieldset className="mt-6 space-y-3">
            <legend className="sr-only">Choose one answer</legend>
            {q.options.map((opt, i) => {
              if (!opt) return null;
              const chosen = answers[q.id] === i;
              return (
                <label
                  key={i}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 p-4 transition ${chosen ? "border-[var(--site)] bg-[color-mix(in_srgb,var(--site)_7%,white)]" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"}`}
                >
                  <input type="radio" name={`q${q.id}`} className="sr-only" checked={chosen} onChange={() => setAnswers({ ...answers, [q.id]: i })} />
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${chosen ? "text-white" : "bg-slate-100 text-slate-600"}`} style={chosen ? { background: "var(--site)" } : undefined}>
                    {LETTERS[i]}
                  </span>
                  <span className="text-[15px]">{opt}</span>
                </label>
              );
            })}
          </fieldset>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <button type="button" disabled={current === 0} onClick={() => setCurrent(current - 1)} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40">
              <ArrowLeft size={16} aria-hidden /> Previous
            </button>
            <button
              type="button"
              onClick={() => { const next = new Set(flagged); if (next.has(q.id)) next.delete(q.id); else next.add(q.id); setFlagged(next); }}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold ${flagged.has(q.id) ? "bg-amber-50 text-amber-800" : "text-slate-600 hover:bg-slate-100"}`}
              aria-pressed={flagged.has(q.id)}
            >
              <Flag size={15} aria-hidden /> {flagged.has(q.id) ? "Flagged" : "Flag"}
            </button>
            {current < qs.length - 1 ? (
              <BrandButton type="button" onClick={() => setCurrent(current + 1)}>Next <ArrowRight size={16} aria-hidden /></BrandButton>
            ) : (
              <BrandButton type="button" onClick={submit} disabled={submitting}>
                {submitting && <Loader2 size={15} className="animate-spin" aria-hidden />} Submit test
              </BrandButton>
            )}
          </div>
          {submitError && <div className="mt-4"><ErrorNote message={submitError} /></div>}
        </Panel>

        <Panel title="Questions" bodyClass="p-4">
          <div className="grid grid-cols-5 gap-2">
            {qs.map((x, i) => {
              const done = answers[x.id] !== undefined;
              const flag = flagged.has(x.id);
              return (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => setCurrent(i)}
                  aria-label={`Question ${i + 1}${done ? ", answered" : ""}${flag ? ", flagged" : ""}`}
                  aria-current={i === current ? "step" : undefined}
                  className={`relative h-10 rounded-lg text-sm font-semibold transition ${i === current ? "ring-2 ring-slate-900 ring-offset-1" : ""} ${done ? "text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
                  style={done ? { background: "var(--site)" } : undefined}
                >
                  {i + 1}
                  {flag && <Flag size={10} className="absolute right-0.5 top-0.5 fill-amber-400 text-amber-500" aria-hidden />}
                </button>
              );
            })}
          </div>
          <ul className="mt-4 space-y-1.5 text-xs text-slate-500">
            <li className="flex items-center gap-2"><span className="h-3 w-3 rounded" style={{ background: "var(--site)" }} aria-hidden /> Answered</li>
            <li className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-slate-100 ring-1 ring-slate-200" aria-hidden /> Not answered</li>
            <li className="flex items-center gap-2"><Flag size={12} className="fill-amber-400 text-amber-500" aria-hidden /> Flagged</li>
          </ul>
          <BrandButton type="button" className="mt-5 w-full" onClick={submit} disabled={submitting}>
            {submitting && <Loader2 size={15} className="animate-spin" aria-hidden />} Submit test
          </BrandButton>
        </Panel>
      </div>
    </div>
  );
}

export default function TestPage() {
  return <Suspense fallback={<Spinner />}><TakeTest /></Suspense>;
}
