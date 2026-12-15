"use client";
import { useEffect, useState } from "react";
import { PlayCircle, Search, X } from "lucide-react";
import { Empty, ErrorNote, PageTitle, Spinner, fmtDate, useStudentData, type Paged } from "@/components/site/portal";

interface Vid { id: number; video_id: string; title: string; category: string; created_at: string }

function Thumb({ v }: { v: Vid }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="relative aspect-video overflow-hidden bg-slate-900">
      {!broken && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`https://i.ytimg.com/vi/${encodeURIComponent(v.video_id)}/hqdefault.jpg`} alt="" className="h-full w-full object-cover opacity-90 transition group-hover:scale-105" onError={() => setBroken(true)} />
      )}
      {broken && <div className="absolute inset-0" style={{ background: "linear-gradient(135deg, var(--site), color-mix(in srgb, var(--site) 50%, black))" }} />}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-lg transition group-hover:scale-110"><PlayCircle size={30} aria-hidden /></span>
      </span>
    </div>
  );
}

export default function VideosPage() {
  const { data, error } = useStudentData<Paged<Vid>>("/videos?per_page=100");
  const [playing, setPlaying] = useState<Vid | null>(null);
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");

  useEffect(() => {
    if (!playing) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setPlaying(null); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [playing]);

  if (error) return <ErrorNote message={error} />;
  if (!data) return <Spinner />;
  const cats = ["All", ...Array.from(new Set(data.items.map((v) => v.category).filter(Boolean)))];
  const list = data.items.filter((v) => (cat === "All" || v.category === cat) && v.title.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div>
      <PageTitle
        title="Videos"
        subtitle="Free lessons and tips from your teachers."
        icon={PlayCircle}
        actions={
          <label className="relative w-full sm:w-64">
            <span className="sr-only">Search videos</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search videos" className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none focus:border-[var(--site)]" />
          </label>
        }
      />
      {cats.length > 2 && (
        <div className="mb-5 flex flex-wrap gap-2">
          {cats.map((c) => (
            <button key={c} type="button" onClick={() => setCat(c)} aria-pressed={cat === c} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${cat === c ? "text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`} style={cat === c ? { background: "var(--site)" } : undefined}>{c}</button>
          ))}
        </div>
      )}
      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white"><Empty icon={PlayCircle} title={query ? "No videos match your search" : "No videos yet"} /></div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((v) => (
            <button key={v.id} type="button" onClick={() => setPlaying(v)} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm tap transition hover:-translate-y-0.5 hover:shadow-md">
              <Thumb v={v} />
              <div className="p-4">
                <h2 className="line-clamp-2 font-semibold leading-snug">{v.title}</h2>
                <p className="mt-1 text-xs text-slate-500">{[v.category, fmtDate(v.created_at)].filter(Boolean).join(" · ")}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {playing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={playing.title}>
          <button type="button" className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setPlaying(null)} aria-label="Close video" />
          <div className="relative w-full max-w-4xl overflow-hidden rounded-2xl bg-black shadow-2xl">
            <div className="flex items-center justify-between gap-3 bg-slate-900 px-4 py-3 text-white">
              <p className="truncate font-semibold">{playing.title}</p>
              <button type="button" onClick={() => setPlaying(null)} className="rounded-lg p-1.5 hover:bg-white/10" aria-label="Close video"><X size={18} /></button>
            </div>
            <iframe className="aspect-video w-full" src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(playing.video_id)}?autoplay=1`} title={playing.title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          </div>
        </div>
      )}
    </div>
  );
}
