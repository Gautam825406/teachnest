"use client";
import { useState } from "react";
import Link from "next/link";
import { BookMarked, Download, FileText, Folder, Library, ScrollText, Search } from "lucide-react";
import { resolveFileUrl } from "@/lib/api";
import { formatPrice } from "@/lib/site";
import { Empty, ErrorNote, PageTitle, Spinner, Tabs, fmtDate, usePortal, useStudentData, type Paged } from "@/components/site/portal";

interface Note { id: number; title: string; folder: string; kind: string; file_url: string; description: string; created_at: string }
interface Paper { id: number; title: string; year: number | null; file_url: string; created_at: string }
interface Ebook { id: number; title: string; price: number; file_url: string; cover_url: string; created_at: string }
type Tab = "notes" | "papers" | "ebooks" | "syllabus";

function OpenButton({ url }: { url: string }) {
  const href = resolveFileUrl(url);
  if (!href) return <span className="text-xs text-slate-400">File coming soon</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold text-white shadow-sm hover:brightness-110" style={{ background: "var(--site)" }}>
      <Download size={14} aria-hidden /> Open
    </a>
  );
}

function Row({ icon: Icon, tint, title, meta, action }: { icon: typeof FileText; tint: string; title: string; meta: string; action: React.ReactNode }) {
  return (
    <li className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tint}`}><Icon size={20} aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <h2 className="truncate font-semibold">{title}</h2>
        {meta && <p className="truncate text-xs text-slate-500">{meta}</p>}
      </div>
      {action}
    </li>
  );
}

export default function LibraryPage() {
  const { base } = usePortal();
  const [tab, setTab] = useState<Tab>("notes");
  const [query, setQuery] = useState("");
  const notes = useStudentData<Paged<Note>>("/notes?per_page=100");
  const papers = useStudentData<Paged<Paper>>("/previous-papers?per_page=100");
  const ebooks = useStudentData<Paged<Ebook>>("/ebooks?per_page=100");
  const syllabus = useStudentData<Paged<Note>>("/syllabus?per_page=100");

  const err = notes.error || papers.error || ebooks.error || syllabus.error;
  if (err) return <ErrorNote message={err} />;
  if (!notes.data || !papers.data || !ebooks.data || !syllabus.data) return <Spinner />;

  const match = (t: string) => t.toLowerCase().includes(query.trim().toLowerCase());
  const noteList = notes.data.items.filter((n) => n.kind !== "syllabus" && match(n.title));
  const sylList = syllabus.data.items.filter((n) => match(n.title));
  const paperList = papers.data.items.filter((p) => match(p.title));
  const bookList = ebooks.data.items.filter((b) => match(b.title));

  const empty = (what: string) => <div className="rounded-2xl border border-dashed border-slate-300 bg-white"><Empty icon={Library} title={query ? `No ${what} match your search` : `No ${what} yet`} /></div>;

  return (
    <div>
      <PageTitle
        title="Library"
        subtitle="Notes, previous papers, e-books and syllabus — all in one place."
        icon={Library}
        actions={
          <label className="relative w-full sm:w-64">
            <span className="sr-only">Search the library</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search the library" className="h-10 w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm outline-none focus:border-[var(--site)]" />
          </label>
        }
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "notes", label: "Notes", count: noteList.length },
          { key: "papers", label: "Previous papers", count: paperList.length },
          { key: "ebooks", label: "E-books", count: bookList.length },
          { key: "syllabus", label: "Syllabus", count: sylList.length },
        ]}
      />

      {tab === "notes" && (noteList.length === 0 ? empty("notes") : (
        <ul className="space-y-3">
          {noteList.map((n) => (
            <Row key={n.id} icon={n.kind === "folder" ? Folder : FileText} tint="bg-sky-50 text-sky-700" title={n.title} meta={[n.folder, n.description, fmtDate(n.created_at)].filter(Boolean).join(" · ")} action={<OpenButton url={n.file_url} />} />
          ))}
        </ul>
      ))}

      {tab === "papers" && (paperList.length === 0 ? empty("papers") : (
        <ul className="space-y-3">
          {paperList.map((p) => (
            <Row key={p.id} icon={ScrollText} tint="bg-violet-50 text-violet-700" title={p.title} meta={p.year ? `Year ${p.year}` : ""} action={<OpenButton url={p.file_url} />} />
          ))}
        </ul>
      ))}

      {tab === "ebooks" && (bookList.length === 0 ? empty("e-books") : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {bookList.map((b) => {
            const cover = resolveFileUrl(b.cover_url);
            return (
              <article key={b.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex aspect-[3/4] items-center justify-center" style={{ background: "linear-gradient(160deg, color-mix(in srgb, var(--site) 22%, white), color-mix(in srgb, var(--site) 6%, white))" }}>
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cover} alt="" className="h-full w-full object-cover" />
                  ) : <BookMarked size={40} style={{ color: "var(--site)" }} aria-hidden />}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h2 className="font-semibold leading-snug">{b.title}</h2>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                    <span className="text-sm font-bold">{formatPrice(b.price)}</span>
                    {b.price > 0 ? (
                      <Link href={`${base}/help?about=${encodeURIComponent(`E-book: ${b.title}`)}`} className="text-sm font-semibold hover:underline" style={{ color: "var(--site)" }}>Request access</Link>
                    ) : <OpenButton url={b.file_url} />}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ))}

      {tab === "syllabus" && (sylList.length === 0 ? empty("syllabus files") : (
        <ul className="space-y-3">
          {sylList.map((n) => (
            <Row key={n.id} icon={ScrollText} tint="bg-emerald-50 text-emerald-700" title={n.title} meta={n.description} action={<OpenButton url={n.file_url} />} />
          ))}
        </ul>
      ))}
    </div>
  );
}
