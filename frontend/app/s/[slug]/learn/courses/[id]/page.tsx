"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Loader2, Lock, PlayCircle } from "lucide-react";
import { resolveFileUrl } from "@/lib/api";
import { studentFetch } from "@/lib/site";
import { usePortal } from "@/components/site/portal";

interface Video { id: number; title: string; video_url: string; duration_seconds?: number | null; is_free_preview: boolean }
interface Topic { id: number; name: string; videos: Video[] }
interface Subject { id: number; name: string; topics: Topic[] }
interface Content { course: { id: number; title: string; description: string }; subjects: Subject[]; videos: Video[] }

function duration(s?: number | null) {
  if (!s) return "";
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

/** YouTube links play in an embed; anything else as a plain video file. */
function Player({ video }: { video: Video }) {
  const url = video.video_url || "";
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) {
    return <iframe className="aspect-video w-full" src={`https://www.youtube-nocookie.com/embed/${yt[1]}`} title={video.title} allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />;
  }
  if (!url) return <div className="flex aspect-video items-center justify-center text-sm text-white/70">This video has no file yet.</div>;
  return <video key={video.id} className="aspect-video w-full bg-black" src={resolveFileUrl(url)} controls controlsList="nodownload" />;
}

function CourseView({ id }: { id: number }) {
  const { base } = usePortal();
  const [data, setData] = useState<Content | null>(null);
  const [enrolled, setEnrolled] = useState(false);
  const [current, setCurrent] = useState<Video | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([studentFetch<Content>(`/courses/${id}/content`), studentFetch<{ items: { id: number }[] }>("/my-courses")])
      .then(([content, mine]) => {
        const isMine = mine.items.some((c) => c.id === id);
        setData(content);
        setEnrolled(isMine);
        const list = [...content.videos, ...content.subjects.flatMap((s) => s.topics.flatMap((t) => t.videos))];
        setCurrent(list.find((v) => isMine || v.is_free_preview) || null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load this course."));
  }, [id]);

  if (error) return <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">{error}</p>;
  if (!data) return <div className="flex justify-center py-24"><Loader2 className="animate-spin text-slate-400" aria-label="Loading" /></div>;

  const groups: { title: string; videos: Video[] }[] = [
    ...(data.videos.length ? [{ title: "Course videos", videos: data.videos }] : []),
    ...data.subjects.flatMap((s) => s.topics.filter((t) => t.videos.length).map((t) => ({ title: `${s.name} · ${t.name}`, videos: t.videos }))),
  ];
  const total = groups.reduce((n, g) => n + g.videos.length, 0);

  return (
    <div>
      <Link href={`${base}/courses`} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
        <ArrowLeft size={16} aria-hidden /> My courses
      </Link>
      <h1 className="mt-3 text-2xl font-bold">{data.course.title}</h1>
      {data.course.description && <p className="mt-1 max-w-3xl text-slate-600">{data.course.description}</p>}

      {!enrolled && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>{total ? "You're viewing the free previews. Enrol to unlock every lesson." : "You're not enrolled in this course yet."}</span>
          <Link href={`${base}/courses?course=${id}`} className="rounded-lg px-3 py-1.5 font-semibold text-white" style={{ background: "var(--site)" }}>Enrol now</Link>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div>
          <div className="overflow-hidden rounded-2xl bg-slate-900 shadow-sm">
            {current ? <Player video={current} /> : (
              <div className="flex aspect-video flex-col items-center justify-center gap-2 text-white/70">
                <PlayCircle size={40} aria-hidden />
                <p className="text-sm">{total ? "Enrol to start watching." : "No lessons have been added yet."}</p>
              </div>
            )}
          </div>
          {current && <h2 className="mt-4 text-lg font-semibold">{current.title}</h2>}
        </div>

        <aside className="rounded-2xl border border-slate-200 bg-white" aria-label="Lessons">
          <p className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">{total} lesson{total === 1 ? "" : "s"}</p>
          <div className="max-h-[32rem] overflow-y-auto">
            {groups.length === 0 && <p className="p-4 text-sm text-slate-500">Lessons will appear here once the institute adds them.</p>}
            {groups.map((g) => (
              <div key={g.title}>
                <p className="bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{g.title}</p>
                <ul>
                  {g.videos.map((v) => {
                    const open = enrolled || v.is_free_preview;
                    const active = current?.id === v.id;
                    return (
                      <li key={v.id}>
                        <button
                          type="button"
                          disabled={!open}
                          onClick={() => setCurrent(v)}
                          aria-current={active ? "true" : undefined}
                          className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition ${active ? "bg-[color-mix(in_srgb,var(--site)_10%,white)] font-semibold" : "hover:bg-slate-50"} disabled:cursor-not-allowed disabled:text-slate-400`}
                        >
                          {open ? <PlayCircle size={18} className="shrink-0" style={{ color: "var(--site)" }} aria-hidden /> : <Lock size={16} className="shrink-0" aria-hidden />}
                          <span className="min-w-0 flex-1 truncate">{v.title}</span>
                          {!enrolled && v.is_free_preview && <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">Free</span>}
                          <span className="text-xs text-slate-400">{duration(v.duration_seconds)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function CoursePage() {
  const { id } = useParams<{ id: string }>();
  return <CourseView id={Number(id)} />;
}
