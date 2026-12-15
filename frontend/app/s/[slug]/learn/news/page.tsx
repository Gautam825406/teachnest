"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Briefcase, Newspaper } from "lucide-react";
import { resolveFileUrl } from "@/lib/api";
import { Empty, ErrorNote, PageTitle, Spinner, Tabs, fmtDate, useStudentData } from "@/components/site/portal";

interface Home {
  current_affairs: { id: number; title: string; content: string; language: string; published_date: string | null; created_at: string }[];
  jobs: { id: number; title: string; description: string; thumbnail_url: string; created_at: string }[];
}

function Expandable({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  return (
    <>
      <p className={`mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-600 ${open ? "" : "line-clamp-3"}`}>{text}</p>
      {text.length > 220 && <button type="button" onClick={() => setOpen(!open)} className="mt-1 text-sm font-semibold" style={{ color: "var(--site)" }}>{open ? "Show less" : "Read more"}</button>}
    </>
  );
}

function NewsInner() {
  const [tab, setTab] = useState<"news" | "jobs">(useSearchParams().get("tab") === "jobs" ? "jobs" : "news");
  const { data, error } = useStudentData<Home>("/home");
  if (error) return <ErrorNote message={error} />;
  if (!data) return <Spinner />;
  return (
    <div>
      <PageTitle title="News & jobs" subtitle="Current affairs to stay exam-ready, and the latest job alerts." icon={Newspaper} />
      <Tabs value={tab} onChange={setTab} tabs={[{ key: "news", label: "Current affairs", count: data.current_affairs.length }, { key: "jobs", label: "Latest jobs", count: data.jobs.length }]} />
      {tab === "news" ? (
        data.current_affairs.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white"><Empty icon={Newspaper} title="No current affairs yet" /></div> : (
          <ul className="space-y-4">
            {data.current_affairs.map((c) => (
              <li key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <span className="rounded-md px-2 py-0.5 font-semibold" style={{ background: "color-mix(in srgb, var(--site) 12%, white)", color: "var(--site)" }}>{c.language || "News"}</span>
                  {fmtDate(c.published_date || c.created_at)}
                </p>
                <h2 className="mt-2 font-semibold">{c.title}</h2>
                <Expandable text={c.content} />
              </li>
            ))}
          </ul>
        )
      ) : data.jobs.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white"><Empty icon={Briefcase} title="No job alerts yet" /></div> : (
        <ul className="grid gap-4 md:grid-cols-2">
          {data.jobs.map((j) => {
            const img = resolveFileUrl(j.thumbnail_url);
            return (
              <li key={j.id} className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                {img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={img} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                ) : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><Briefcase size={22} aria-hidden /></span>}
                <div className="min-w-0">
                  <h2 className="font-semibold">{j.title}</h2>
                  <p className="text-xs text-slate-400">Posted {fmtDate(j.created_at)}</p>
                  <Expandable text={j.description} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function NewsPage() {
  return <Suspense fallback={<Spinner />}><NewsInner /></Suspense>;
}
