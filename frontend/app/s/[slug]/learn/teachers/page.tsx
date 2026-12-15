"use client";
import { useState } from "react";
import { Briefcase, Quote, Users } from "lucide-react";
import { resolveFileUrl } from "@/lib/api";
import { initials } from "@/lib/site";
import { Empty, ErrorNote, PageTitle, Spinner, useStudentData, type Paged } from "@/components/site/portal";

interface Teacher { id: number; name: string; subject: string; experience_years: number; tagline: string; quote: string; biography: string; photo_url: string; is_active: boolean; display_weight: number }

function TeacherCard({ t }: { t: Teacher }) {
  const [more, setMore] = useState(false);
  const photo = resolveFileUrl(t.photo_url);
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="h-20" style={{ background: "linear-gradient(120deg, var(--site), color-mix(in srgb, var(--site) 55%, #8b5cf6))" }} aria-hidden />
      <div className="-mt-10 flex flex-1 flex-col px-5 pb-5">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="h-20 w-20 rounded-2xl border-4 border-white object-cover shadow" />
        ) : (
          <span className="flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-white text-xl font-bold text-white shadow" style={{ background: "var(--site)" }}>{initials(t.name)}</span>
        )}
        <h2 className="mt-3 text-lg font-bold">{t.name}</h2>
        <p className="text-sm font-medium" style={{ color: "var(--site)" }}>{t.subject}</p>
        {t.experience_years > 0 && <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500"><Briefcase size={13} aria-hidden /> {t.experience_years} years of teaching</p>}
        {t.tagline && <p className="mt-3 text-sm text-slate-600">{t.tagline}</p>}
        {t.quote && <p className="mt-3 flex gap-2 rounded-xl bg-slate-50 p-3 text-sm italic text-slate-600"><Quote size={14} className="mt-0.5 shrink-0 text-slate-400" aria-hidden /> {t.quote}</p>}
        {t.biography && (
          <>
            <p className={`mt-3 text-sm text-slate-600 ${more ? "" : "line-clamp-3"}`}>{t.biography}</p>
            {t.biography.length > 160 && (
              <button type="button" onClick={() => setMore(!more)} className="mt-1 self-start text-sm font-semibold" style={{ color: "var(--site)" }}>{more ? "Show less" : "Read more"}</button>
            )}
          </>
        )}
      </div>
    </article>
  );
}

export default function TeachersPage() {
  const { data, error } = useStudentData<Paged<Teacher>>("/teachers?per_page=100");
  if (error) return <ErrorNote message={error} />;
  if (!data) return <Spinner />;
  const list = data.items.filter((t) => t.is_active !== false).sort((a, b) => (b.display_weight || 0) - (a.display_weight || 0));
  return (
    <div>
      <PageTitle title="Our teachers" subtitle="Meet the faculty who will guide you." icon={Users} />
      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white"><Empty icon={Users} title="No teachers listed yet" /></div>
      ) : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{list.map((t) => <TeacherCard key={t.id} t={t} />)}</div>}
    </div>
  );
}
