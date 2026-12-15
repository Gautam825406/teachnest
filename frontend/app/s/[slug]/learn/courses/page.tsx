"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, BookOpen, CheckCircle2, GraduationCap, Loader2, Package, PlayCircle, Search } from "lucide-react";
import { ApiError } from "@/lib/api";
import { formatPrice, studentFetch } from "@/lib/site";
import { CourseThumb, Empty, ErrorNote, PageTitle, Spinner, usePortal, useStudentData, type Course, type Paged } from "@/components/site/portal";

interface Bundle { id: number; name: string; description: string; price: number; course_ids: number[]; test_series_ids: number[]; ebook_ids: number[] }

function CoursesInner() {
  const { site, base } = usePortal();
  const params = useSearchParams();
  const highlight = Number(params.get("course")) || null;
  const mine = useStudentData<Paged<Course>>("/my-courses");
  const all = useStudentData<Paged<Course>>("/courses?per_page=100");
  const bundles = useStudentData<Paged<Bundle>>("/bundles?per_page=50");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (highlight && all.data) document.getElementById(`course-${highlight}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlight, all.data]);

  const owned = new Set((mine.data?.items || []).map((c) => c.id));
  const catalogue = (all.data?.items || []).filter((c) => c.show_in_app !== false && !owned.has(c.id) && c.title.toLowerCase().includes(query.trim().toLowerCase()));
  const courseTitle = (id: number) => all.data?.items.find((c) => c.id === id)?.title;

  async function buy(kind: "course" | "bundle", id: number, price: number, title: string) {
    setBusy(`${kind}-${id}`);
    setNotice(null);
    try {
      if (kind === "course" && !price) {
        await studentFetch(`/courses/${id}/purchase`, { method: "POST" });
        setNotice({ tone: "ok", text: `You're enrolled in ${title}.` });
        await mine.reload();
        return;
      }
      const order = await studentFetch<{ payment_link?: string | null }>("/payments/create-order", { method: "POST", body: JSON.stringify({ item_type: kind, item_id: id }) });
      if (order.payment_link) window.location.href = order.payment_link;
      else setNotice({ tone: "error", text: "The payment page could not be opened. Please try again or contact the institute." });
    } catch (e) {
      const text = e instanceof ApiError && e.status === 503
        ? `Online payment isn't set up yet for ${site.institute.name}. Please contact the institute to enrol.`
        : e instanceof Error ? e.message : "Could not complete this. Please try again.";
      setNotice({ tone: "error", text });
    } finally {
      setBusy(null);
    }
  }

  if (mine.error || all.error) return <ErrorNote message={mine.error || all.error || ""} />;
  if (!mine.data || !all.data) return <Spinner />;

  return (
    <div className="space-y-10">
      <PageTitle title="My courses" subtitle="Continue where you left off, or pick something new." icon={GraduationCap} />

      {notice && (
        <p role="status" className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${notice.tone === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
          {notice.tone === "ok" && <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden />}{notice.text}
        </p>
      )}

      <section aria-label="Enrolled courses">
        {mine.data.items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white">
            <Empty icon={BookOpen} title="No courses yet" text="Browse the courses below and enrol to start learning." />
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {mine.data.items.map((c) => (
              <Link key={c.id} href={`${base}/courses/${c.id}`} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm tap transition hover:-translate-y-0.5 hover:shadow-md">
                <CourseThumb course={c} />
                <div className="p-4">
                  <h3 className="font-semibold leading-snug">{c.title}</h3>
                  <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: "var(--site)" }}>
                    <PlayCircle size={16} aria-hidden /> Continue learning <ArrowRight size={14} className="transition group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="explore">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="explore" className="flex items-center gap-2 text-lg font-bold"><BookOpen size={20} aria-hidden /> Explore courses</h2>
          <label className="relative w-full sm:w-64">
            <span className="sr-only">Search courses</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search courses" className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none focus:border-[var(--site)]" />
          </label>
        </div>
        {catalogue.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            {query ? "No courses match your search." : "You're enrolled in every course on offer."}
          </p>
        ) : (
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {catalogue.map((c) => (
              <article id={`course-${c.id}`} key={c.id} className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm ${highlight === c.id ? "border-[var(--site)] ring-2 ring-[color-mix(in_srgb,var(--site)_30%,transparent)]" : "border-slate-200"}`}>
                <CourseThumb course={c} />
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="font-semibold leading-snug">{c.title}</h3>
                  {c.description && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{c.description}</p>}
                  <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                    <div>
                      <span className="text-lg font-bold">{formatPrice(c.price)}</span>
                      {c.mrp > c.price && <span className="ml-2 text-sm text-slate-400 line-through">{formatPrice(c.mrp)}</span>}
                      {c.mrp > c.price && c.price > 0 && <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700">{Math.round((1 - c.price / c.mrp) * 100)}% off</span>}
                      {c.validity_days > 0 && <p className="text-xs text-slate-500">{c.validity_days} days access</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => buy("course", c.id, c.price, c.title)}
                      disabled={busy !== null}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
                      style={{ background: "var(--site)" }}
                    >
                      {busy === `course-${c.id}` && <Loader2 size={14} className="animate-spin" aria-hidden />}
                      {c.price ? "Buy now" : "Enrol free"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {!!bundles.data?.items.length && (
        <section aria-labelledby="bundles">
          <h2 id="bundles" className="flex items-center gap-2 text-lg font-bold"><Package size={20} aria-hidden /> Value bundles</h2>
          <div className="mt-4 grid gap-5 md:grid-cols-2">
            {bundles.data.items.map((b) => (
              <article key={b.id} className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div aria-hidden className="absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-10" style={{ background: "var(--site)" }} />
                <h3 className="text-lg font-bold">{b.name}</h3>
                {b.description && <p className="mt-1 text-sm text-slate-500">{b.description}</p>}
                <ul className="mt-3 space-y-1 text-sm text-slate-700">
                  {b.course_ids.map((id) => courseTitle(id) && <li key={`c${id}`} className="flex items-center gap-2"><CheckCircle2 size={14} className="text-emerald-600" aria-hidden /> {courseTitle(id)}</li>)}
                  {b.test_series_ids.length > 0 && <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-emerald-600" aria-hidden /> {b.test_series_ids.length} test series</li>}
                  {b.ebook_ids.length > 0 && <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-emerald-600" aria-hidden /> {b.ebook_ids.length} e-books</li>}
                </ul>
                <div className="mt-5 flex items-center justify-between">
                  <span className="text-xl font-bold">{formatPrice(b.price)}</span>
                  <button
                    type="button"
                    onClick={() => buy("bundle", b.id, b.price, b.name)}
                    disabled={busy !== null || !b.price}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
                    style={{ background: "var(--site)" }}
                  >
                    {busy === `bundle-${b.id}` && <Loader2 size={14} className="animate-spin" aria-hidden />} Buy bundle
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function CoursesPage() {
  return <Suspense fallback={<Spinner />}><CoursesInner /></Suspense>;
}
