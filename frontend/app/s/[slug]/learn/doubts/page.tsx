"use client";
import { useState } from "react";
import { Bot, GraduationCap, Loader2, MessageCircleQuestion, Send } from "lucide-react";
import { studentFetch } from "@/lib/site";
import { BrandButton, Empty, ErrorNote, PageTitle, Panel, Spinner, StatusPill, fmtDate, inputCls, useStudentData, type Paged } from "@/components/site/portal";

interface Doubt { id: number; subject: string; topic: string; question: string; ai_answer: string; teacher_reply: string; teacher_name: string; status: string; created_at: string; answered_at: string | null }

function statusOf(d: Doubt) {
  if (d.teacher_reply) return <StatusPill tone="good">Teacher answered</StatusPill>;
  if (d.ai_answer) return <StatusPill tone="info" icon={Bot}>AI answered · teacher may add more</StatusPill>;
  return <StatusPill tone="warn">Waiting for a teacher</StatusPill>;
}

export default function DoubtsPage() {
  const list = useStudentData<Paged<Doubt>>("/doubts?per_page=50");
  const subjects = useStudentData<{ subjects: string[] }>("/doubts/subjects");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  async function ask() {
    if (question.trim().length < 5) { setErr("Please describe your doubt in a little more detail."); return; }
    setBusy(true); setErr(null); setOkMsg(null);
    try {
      const d = await studentFetch<Doubt>("/doubts", { method: "POST", body: JSON.stringify({ subject, topic, question: question.trim() }) });
      setQuestion(""); setTopic("");
      setOkMsg(d.ai_answer ? "Answered instantly below. A teacher can also reply." : "Sent! A teacher will reply soon.");
      await list.reload();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not send your doubt."); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <PageTitle title="Ask a doubt" subtitle="Stuck on something? Ask here — your teachers will answer." icon={MessageCircleQuestion} />

      <Panel bodyClass="p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Subject</span>
            {subjects.data?.subjects.length ? (
              <select className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)}>
                <option value="">General</option>
                {subjects.data.subjects.map((s) => <option key={s}>{s}</option>)}
              </select>
            ) : (
              <input className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Hindi" maxLength={100} />
            )}
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">Topic <span className="font-normal text-slate-400">(optional)</span></span>
            <input className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Sandhi" maxLength={100} />
          </label>
        </div>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">Your question</span>
          <textarea rows={4} className={inputCls} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Explain what you don't understand…" maxLength={2000} />
        </label>
        {err && <div className="mt-3"><ErrorNote message={err} /></div>}
        {okMsg && <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">{okMsg}</p>}
        <div className="mt-4 flex justify-end">
          <BrandButton type="button" onClick={ask} disabled={busy}>
            {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Send size={15} aria-hidden />} Ask doubt
          </BrandButton>
        </div>
      </Panel>

      <section aria-labelledby="my-doubts">
        <h2 id="my-doubts" className="mb-3 text-lg font-bold">My doubts</h2>
        {list.error ? <ErrorNote message={list.error} /> : !list.data ? <Spinner /> : list.data.items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white"><Empty icon={MessageCircleQuestion} title="No doubts asked yet" text="Your questions and their answers will appear here." /></div>
        ) : (
          <ul className="space-y-4">
            {list.data.items.map((d) => (
              <li key={d.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">{d.subject || "General"}</span>
                  {d.topic && <span>{d.topic}</span>}
                  <span>· {fmtDate(d.created_at, true)}</span>
                  <span className="ml-auto">{statusOf(d)}</span>
                </div>
                <p className="mt-3 whitespace-pre-wrap font-medium text-slate-900">{d.question}</p>
                {d.ai_answer && (
                  <div className="mt-3 rounded-xl bg-sky-50 p-4 text-sm text-slate-700">
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-sky-800"><Bot size={14} aria-hidden /> Instant answer</p>
                    <p className="whitespace-pre-wrap">{d.ai_answer}</p>
                  </div>
                )}
                {d.teacher_reply && (
                  <div className="mt-3 rounded-xl bg-emerald-50 p-4 text-sm text-slate-700">
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-800"><GraduationCap size={14} aria-hidden /> {d.teacher_name || "Teacher"}{d.answered_at ? ` · ${fmtDate(d.answered_at, true)}` : ""}</p>
                    <p className="whitespace-pre-wrap">{d.teacher_reply}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
