"use client";
/* Building blocks shared by every student-portal page. */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, BookOpen, CheckCircle2, Clock, Inbox, Loader2, XCircle, type LucideIcon } from "lucide-react";
import { resolveFileUrl } from "@/lib/api";
import { studentFetch, type PublicSite, type StudentProfile } from "@/lib/site";

/* ---------- Session context (provided by StudentShell) ---------- */

export interface PortalCtx { site: PublicSite; student: StudentProfile; base: string }
export const PortalContext = createContext<PortalCtx | null>(null);
export function usePortal(): PortalCtx {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error("usePortal must be used inside StudentShell");
  return ctx;
}

/* ---------- Data ---------- */

/** GET a student endpoint (relative to /api/student). */
export function useStudentData<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!path);
  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try {
      setData(await studentFetch<T>(path));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this.");
    } finally {
      setLoading(false);
    }
  }, [path]);
  useEffect(() => { load(); }, [load]);
  return { data, error, loading, reload: load, setData };
}

export type Paged<T> = { items: T[]; total: number };

/* ---------- Formatting ---------- */

export function fmtDate(v?: string | null, withTime = false) {
  if (!v) return "";
  const d = new Date(v.length <= 10 ? `${v}T00:00:00` : v.endsWith("Z") || v.includes("+") ? v : `${v}Z`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", withTime ? { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" } : { day: "numeric", month: "short", year: "numeric" });
}

export function toDate(v?: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v.length <= 10 ? `${v}T23:59:59` : v.endsWith("Z") || v.includes("+") ? v : `${v}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function daysUntil(v?: string | null): number | null {
  const d = toDate(v);
  if (!d) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86_400_000);
}

export function pct(score: number, total: number) {
  return total > 0 ? Math.round((score / total) * 100) : 0;
}

export function youtubeId(url?: string | null): string | null {
  if (!url) return null;
  if (/^[\w-]{11}$/.test(url)) return url;
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : null;
}

/* ---------- UI ---------- */

export function PageTitle({ title, subtitle, icon: Icon, actions }: { title: string; subtitle?: string; icon?: LucideIcon; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 lg:mb-6">
      <div className="max-lg:w-full">
        {/* On phones the app bar already shows the page title. */}
        <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-slate-900 max-lg:sr-only">
          {Icon && (
            <span className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm" style={{ background: "var(--site)" }}>
              <Icon size={18} aria-hidden />
            </span>
          )}
          {title}
        </h1>
        {subtitle && <p className="text-[13px] text-slate-500 lg:mt-1.5 lg:text-sm">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Panel({ title, icon: Icon, action, children, className = "", bodyClass = "p-5" }: { title?: string; icon?: LucideIcon; action?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={`rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${className}`}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900">
            {Icon && <Icon size={17} style={{ color: "var(--site)" }} aria-hidden />} {title}
          </h2>
          {action}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function SeeAll({ href, label = "See all" }: { href: string; label?: string }) {
  return <Link href={href} className="text-[13px] font-semibold hover:underline" style={{ color: "var(--site)" }}>{label}</Link>;
}

export function Empty({ icon: Icon = Inbox, title, text, action }: { icon?: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--site)_10%,white)]" style={{ color: "var(--site)" }}>
        <Icon size={22} aria-hidden />
      </span>
      <p className="mt-3 font-semibold text-slate-800">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return <div className="flex justify-center py-16"><Loader2 className="animate-spin text-slate-400" aria-label={label} /></div>;
}

export function ErrorNote({ message }: { message: string }) {
  return <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{message}</p>;
}

/** Skeleton block for loading states. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-slate-100 ${className}`} aria-hidden />;
}

type Tone = "good" | "warn" | "bad" | "info" | "muted";
const TONES: Record<Tone, { cls: string; icon: LucideIcon }> = {
  good: { cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", icon: CheckCircle2 },
  warn: { cls: "bg-amber-50 text-amber-800 ring-amber-600/25", icon: Clock },
  bad: { cls: "bg-red-50 text-red-700 ring-red-600/20", icon: XCircle },
  info: { cls: "bg-sky-50 text-sky-700 ring-sky-600/20", icon: AlertTriangle },
  muted: { cls: "bg-slate-100 text-slate-600 ring-slate-500/15", icon: Clock },
};

/** Status pill: always icon + words, never colour alone. */
export function StatusPill({ tone, children, icon }: { tone: Tone; children: ReactNode; icon?: LucideIcon }) {
  const t = TONES[tone];
  const Icon = icon ?? t.icon;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${t.cls}`}>
      <Icon size={12} aria-hidden /> {children}
    </span>
  );
}

export function BrandButton({ children, className = "", ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      className={`tap inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 lg:h-10 ${className}`}
      style={{ background: "var(--site)", ...(rest.style || {}) }}
    >
      {children}
    </button>
  );
}

export function BrandLink({ href, children, className = "", variant = "solid" }: { href: string; children: ReactNode; className?: string; variant?: "solid" | "soft" }) {
  return (
    <Link
      href={href}
      className={`tap inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition lg:h-10 ${variant === "solid" ? "text-white shadow-sm hover:brightness-110" : "bg-[color-mix(in_srgb,var(--site)_10%,white)] hover:bg-[color-mix(in_srgb,var(--site)_16%,white)]"} ${className}`}
      style={variant === "solid" ? { background: "var(--site)" } : { color: "var(--site)" }}
    >
      {children}
    </Link>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { key: T; label: string; count?: number }[] }) {
  return (
    <div className="no-scrollbar mb-5 flex gap-1 overflow-x-auto rounded-xl bg-slate-200/60 p-1" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={value === t.key}
          onClick={() => onChange(t.key)}
          className={`tap inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-sm font-semibold transition max-lg:flex-1 max-lg:justify-center ${value === t.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
        >
          {t.label}
          {t.count !== undefined && <span className={`rounded-full px-1.5 text-[11px] ${value === t.key ? "bg-slate-100" : "bg-slate-200/70"}`}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export const inputCls =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 lg:text-[15px] outline-none transition placeholder:text-slate-400 focus:border-[var(--site)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--site)_22%,transparent)]";

export interface Course { id: number; title: string; description: string; price: number; mrp: number; validity_days: number; thumbnail_url: string; show_in_app: boolean }

export function CourseThumb({ course, className = "aspect-video" }: { course: { title: string; thumbnail_url?: string }; className?: string }) {
  const src = resolveFileUrl(course.thumbnail_url);
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: "linear-gradient(135deg, color-mix(in srgb, var(--site) 18%, white), color-mix(in srgb, var(--site) 6%, white))" }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center" style={{ color: "var(--site)" }}>
          <BookOpen size={30} aria-hidden />
          <span className="line-clamp-2 text-xs font-semibold opacity-80">{course.title}</span>
        </div>
      )}
    </div>
  );
}
