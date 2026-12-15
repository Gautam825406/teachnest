"use client";
/* Renders an institute's public website from its sections. Used by the
 * public page (/s/<slug>) and by the editor's live preview, so what the
 * owner sees while editing is exactly what visitors get.
 * All saved text is rendered as plain text (React escapes it). */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight, Award, BookOpen, Briefcase, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck, Clock, GraduationCap,
  Instagram, Mail, MapPin, Menu, MessageCircle, MonitorPlay, Phone, Play, Quote, ShieldCheck, Smartphone, Sparkles, Star, Target, Trophy,
  Users, X, Youtube, type LucideIcon,
} from "lucide-react";
import { resolveFileUrl } from "@/lib/api";
import { formatPrice, initials, type PublicSite, type SiteSection } from "@/lib/site";
import { useLightTheme } from "@/components/site/useLightTheme";

const ICONS: Record<string, LucideIcon> = {
  award: Award, video: MonitorPlay, test: ClipboardCheck, chat: MessageCircle, book: BookOpen, star: Star,
  users: Users, trophy: Trophy, clock: Clock, target: Target, phone: Smartphone, shield: ShieldCheck,
};
const FALLBACK_ICONS = [Award, MonitorPlay, ClipboardCheck, MessageCircle, BookOpen, Sparkles];

type Props = {
  site: PublicSite;
  /** Base path of the site, e.g. /s/demo-academy */
  base: string;
  /** Editor preview: links are inert, animations off, sections selectable. */
  preview?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
};

/* ---------------- Small helpers ---------------- */

/** A link that is inert in the editor preview (so clicks never leave the editor). */
function SiteLink({ href, className, style, preview, children, label }: { href: string; className?: string; style?: CSSProperties; preview?: boolean; children: ReactNode; label?: string }) {
  if (preview) return <span className={`${className ?? ""} cursor-default`} style={style}>{children}</span>;
  if (href.startsWith("#")) return <a href={href} className={className} style={style} aria-label={label}>{children}</a>;
  return <Link href={href} className={className} style={style} aria-label={label}>{children}</Link>;
}

function safeHttp(url?: string) {
  return url && /^https?:\/\//i.test(url) ? url : "";
}

function youtubeId(url?: string): string | null {
  if (!url) return null;
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : null;
}

/** Fades content up as it scrolls into view. Content is visible without JS,
 *  and anything already on screen at load is never hidden. */
function Reveal({ children, delay = 0, off, className = "" }: { children: ReactNode; delay?: number; off?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "hidden" | "in">("idle");
  useEffect(() => {
    const el = ref.current;
    if (off || !el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return; // already visible
    setState("hidden");
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setState("in");
        io.disconnect();
      }
    }, { rootMargin: "0px 0px -8% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [off]);
  const cls = state === "idle" ? "" : state === "hidden" ? "site-reveal" : "site-reveal site-in";
  return <div ref={ref} className={`${cls} ${className}`} style={state === "in" && delay ? { transitionDelay: `${delay}ms` } : undefined}>{children}</div>;
}

/** "1,000+" counts up from 0 when it scrolls into view. */
function CountUp({ value, off }: { value: string; off?: boolean }) {
  const m = value.match(/^(\D*)([\d,]*\.?\d+)(.*)$/);
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!m || off || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const [, pre, num, post] = m;
    const target = parseFloat(num.replace(/,/g, ""));
    const decimals = (num.split(".")[1] || "").length;
    const grouped = num.includes(",");
    const fmt = (n: number) => pre + (grouped ? n.toLocaleString("en-IN", { maximumFractionDigits: decimals, minimumFractionDigits: decimals }) : n.toFixed(decimals)) + post;
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const start = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - start) / 1400);
        const eased = 1 - Math.pow(1 - p, 3);
        setShown(fmt(target * eased));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      setShown(fmt(0));
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value, off]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={ref} className="tabular-nums">{shown}</span>;
}

function Avatar({ name, photo, className = "h-12 w-12 text-sm", ring }: { name: string; photo?: string; className?: string; ring?: string }) {
  const src = resolveFileUrl(photo);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={`${className} shrink-0 rounded-full object-cover ${ring ?? ""}`} loading="lazy" />
  ) : (
    <span className={`${className} flex shrink-0 items-center justify-center rounded-full font-bold text-white ${ring ?? ""}`} style={{ background: "linear-gradient(140deg, var(--site), color-mix(in srgb, var(--site) 60%, #8b5cf6))" }}>
      {initials(name)}
    </span>
  );
}

function Stars({ n }: { n: number }) {
  return (
    <span className="flex gap-0.5" aria-label={`${n} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map((k) => <Star key={k} size={15} className={k < n ? "fill-amber-400 text-amber-400" : "text-slate-300"} aria-hidden />)}
    </span>
  );
}

function Eyebrow({ children, light }: { children: ReactNode; light?: boolean }) {
  return (
    <p className={`mb-3 inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.16em] ${light ? "text-white/80" : ""}`} style={light ? undefined : { color: "var(--site)" }}>
      <span className="h-px w-6" style={{ background: light ? "rgba(255,255,255,.6)" : "var(--site)" }} aria-hidden /> {children}
    </p>
  );
}

/* ---------------- Testimonials carousel ---------------- */

function TestimonialCarousel({ items, preview }: { items: PublicSite["testimonials"]; preview?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const scroll = useCallback((dir: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>("[data-card]");
    const step = (card?.offsetWidth ?? 320) + 24;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
    if (dir === 1 && atEnd) el.scrollTo({ left: 0, behavior: "smooth" });
    else el.scrollBy({ left: dir * step, behavior: "smooth" });
  }, []);
  useEffect(() => {
    if (preview || paused || items.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => scroll(1), 5500);
    return () => window.clearInterval(t);
  }, [preview, paused, items.length, scroll]);

  return (
    <div onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div ref={track} className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-smooth px-5 pb-4 sm:mx-0 sm:px-0 sm:[&>*:first-child]:ml-auto sm:[&>*:last-child]:mr-auto">
        {items.map((t, j) => (
          <figure key={j} data-card className="relative flex w-[85%] shrink-0 snap-start flex-col rounded-3xl bg-white p-7 shadow-[0_10px_40px_-12px_rgba(15,23,42,0.15)] ring-1 ring-slate-200/70 sm:w-[46%] lg:w-[31.5%]">
            <Quote size={40} className="absolute right-6 top-6 opacity-10" style={{ color: "var(--site)" }} aria-hidden />
            <Stars n={t.rating} />
            <blockquote className="mt-4 flex-1 whitespace-pre-line text-[15.5px] leading-relaxed text-slate-700">“{t.text}”</blockquote>
            <figcaption className="mt-6 flex items-center gap-3 border-t border-slate-100 pt-5">
              <Avatar name={t.name} photo={t.photo_url} className="h-11 w-11 text-sm" />
              <span>
                <span className="block font-semibold text-slate-900">{t.name}</span>
                <span className="block text-xs text-slate-500">Student</span>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
      {items.length > 1 && (
        <div className="mt-4 flex justify-center gap-3">
          <button type="button" onClick={() => scroll(-1)} className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-700 shadow ring-1 ring-slate-200 transition hover:scale-105" aria-label="Previous review"><ChevronLeft size={20} /></button>
          <button type="button" onClick={() => scroll(1)} className="flex h-11 w-11 items-center justify-center rounded-full text-white shadow transition hover:scale-105" style={{ background: "var(--site)" }} aria-label="Next review"><ChevronRight size={20} /></button>
        </div>
      )}
    </div>
  );
}

/* ---------------- Gallery with lightbox ---------------- */

function Gallery({ items, preview }: { items: { image_url: string; caption: string }[]; preview?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const list = items.filter((i) => i.image_url);
  useEffect(() => {
    if (open === null) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((o) => (o === null ? o : (o + 1) % list.length));
      if (e.key === "ArrowLeft") setOpen((o) => (o === null ? o : (o - 1 + list.length) % list.length));
    };
    window.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", key); document.body.style.overflow = ""; };
  }, [open, list.length]);

  return (
    <>
      <div className="columns-2 gap-4 md:columns-3 [&>*]:mb-4">
        {list.map((g, j) => (
          <button
            key={j}
            type="button"
            onClick={() => !preview && setOpen(j)}
            className="group relative block w-full break-inside-avoid overflow-hidden rounded-2xl bg-slate-100 text-left shadow-sm"
            aria-label={g.caption ? `Open photo: ${g.caption}` : `Open photo ${j + 1}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={resolveFileUrl(g.image_url)} alt={g.caption || ""} loading="lazy" className="w-full object-cover transition duration-500 group-hover:scale-105" />
            {g.caption && (
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 pt-10 text-sm font-semibold text-white opacity-0 transition group-hover:opacity-100 max-sm:opacity-100">
                {g.caption}
              </span>
            )}
          </button>
        ))}
      </div>
      {open !== null && list[open] && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Photo viewer" onClick={() => setOpen(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={resolveFileUrl(list[open].image_url)} alt={list[open].caption || ""} className="max-h-[82vh] max-w-full rounded-xl object-contain shadow-2xl" onClick={(e) => e.stopPropagation()} />
          {list[open].caption && <p className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-sm text-white">{list[open].caption}</p>}
          <button type="button" className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20" onClick={() => setOpen(null)} aria-label="Close"><X size={22} /></button>
          {list.length > 1 && (
            <>
              <button type="button" className="absolute left-3 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20" onClick={(e) => { e.stopPropagation(); setOpen((open - 1 + list.length) % list.length); }} aria-label="Previous photo"><ChevronLeft size={24} /></button>
              <button type="button" className="absolute right-3 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20" onClick={(e) => { e.stopPropagation(); setOpen((open + 1) % list.length); }} aria-label="Next photo"><ChevronRight size={24} /></button>
            </>
          )}
        </div>
      )}
    </>
  );
}

/* ---------------- Video (loads YouTube only on click) ---------------- */

function VideoBlock({ url, title, preview }: { url?: string; title?: string; preview?: boolean }) {
  const id = youtubeId(url);
  const [play, setPlay] = useState(false);
  if (!id) {
    const link = safeHttp(url);
    return (
      <div className="flex aspect-video items-center justify-center rounded-3xl bg-slate-900 text-white/70">
        {link && !preview ? <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 font-semibold text-slate-900"><Play size={18} /> Watch video</a> : <p className="text-sm">Add a YouTube link to show your video here.</p>}
      </div>
    );
  }
  return (
    <div className="relative aspect-video overflow-hidden rounded-3xl bg-slate-900 shadow-2xl ring-1 ring-slate-900/10">
      {play && !preview ? (
        <iframe className="absolute inset-0 h-full w-full" src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`} title={title || "Video"} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      ) : (
        <button type="button" onClick={() => setPlay(true)} className="group absolute inset-0 h-full w-full" aria-label={`Play video${title ? `: ${title}` : ""}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" className="h-full w-full object-cover opacity-90 transition duration-500 group-hover:scale-105" loading="lazy" />
          <span className="absolute inset-0 bg-gradient-to-t from-black/50 to-black/10" aria-hidden />
          <span className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-2xl transition group-hover:scale-110">
            <span className="absolute inset-0 animate-ping rounded-full bg-white/40 motion-reduce:hidden" aria-hidden />
            <Play size={30} className="relative ml-1 fill-current" style={{ color: "var(--site)" }} aria-hidden />
          </span>
        </button>
      )}
    </div>
  );
}

/* ---------------- Main renderer ---------------- */

export default function SiteRenderer({ site, base, preview, selectedId, onSelect }: Props) {
  useLightTheme(!preview);
  const color = site.theme?.primary_color || "#2f3f6e";
  const style = { "--site": color } as CSSProperties;
  const name = site.institute.name;
  const logo = resolveFileUrl(site.theme?.logo_url);
  const announcement = site.theme?.announcement?.trim();
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    if (preview) return;
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [preview]);

  const loginHref = `${base}/login`;
  const registerHref = `${base}/login?mode=register`;
  const visible = (t: string) => site.sections.some((s) => s.type === t && s.visible);
  const teachers = site.teachers ?? [];
  const contact = site.contact || {};
  const wa = (contact.whatsapp || "").replace(/\D/g, "");
  const waHref = wa.length >= 10 ? `https://wa.me/${wa.length === 10 ? `91${wa}` : wa}` : "";
  const insta = safeHttp(contact.instagram);
  const yt = safeHttp(contact.youtube);
  const stats = site.sections.find((s) => s.type === "stats" && s.visible)?.items ?? [];

  const NAV = [
    { id: "courses", label: "Courses", show: visible("courses") && site.courses.length > 0 },
    { id: "teachers", label: "Faculty", show: visible("teachers") && teachers.length > 0 },
    { id: "about", label: "About", show: visible("about") },
    { id: "results", label: "Results", show: visible("toppers") && site.toppers.length > 0 },
    { id: "gallery", label: "Gallery", show: site.sections.some((s) => s.type === "gallery" && s.visible && s.items?.some((i) => i.image_url)) },
    { id: "contact", label: "Contact", show: visible("contact") },
  ].filter((n) => n.show);

  const anchorFor = (t: string) => ({ courses: "courses", teachers: "teachers", about: "about", toppers: "results", gallery: "gallery", contact: "contact", faq: "faq" } as Record<string, string>)[t];
  const seen = new Set<string>();

  const wrap = (s: SiteSection, i: number, node: ReactNode) => {
    const id = s.id || String(i);
    const anchor = anchorFor(s.type);
    const anchorId = anchor && !seen.has(anchor) ? (seen.add(anchor), anchor) : undefined;
    if (!preview) return <div key={id} id={anchorId} className="scroll-mt-20">{node}</div>;
    return (
      <div
        key={id}
        onClick={() => onSelect?.(id)}
        className={`relative cursor-pointer transition ${selectedId === id ? "outline outline-[3px] -outline-offset-[3px] outline-sky-500" : "hover:outline hover:outline-2 hover:-outline-offset-2 hover:outline-sky-300"} ${s.visible ? "" : "opacity-40"}`}
      >
        {!s.visible && <span className="absolute right-3 top-3 z-20 rounded bg-slate-900/80 px-2 py-0.5 text-[11px] font-medium text-white">Hidden</span>}
        {node}
      </div>
    );
  };

  const heading = (s: SiteSection, eyebrow?: string, opts: { center?: boolean; light?: boolean } = { center: true }) =>
    s.title || s.subtitle ? (
      <Reveal off={preview} className={`mb-12 ${opts.center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}`}>
        {eyebrow && <Eyebrow light={opts.light}>{eyebrow}</Eyebrow>}
        {s.title && <h2 className={`text-3xl font-bold tracking-tight sm:text-4xl ${opts.light ? "text-white" : "text-slate-900"}`}>{s.title}</h2>}
        {s.subtitle && <p className={`mt-4 text-[16px] leading-relaxed ${opts.light ? "text-white/75" : "text-slate-600"}`}>{s.subtitle}</p>}
      </Reveal>
    ) : null;

  const empty = (text: string) => <p className="rounded-2xl border-2 border-dashed border-slate-300 bg-white/60 p-10 text-center text-sm text-slate-500">{text}</p>;

  const primaryBtn = (label: string, href = registerHref, light = false) => (
    <SiteLink preview={preview} href={href} className={`group inline-flex h-12 items-center gap-2 rounded-full px-7 text-[15px] font-semibold shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl ${light ? "bg-white text-slate-900" : "text-white"}`} style={light ? undefined : { background: "var(--site)" }}>
      {label} <ArrowRight size={17} className="transition group-hover:translate-x-1" aria-hidden />
    </SiteLink>
  );

  const render = (s: SiteSection, i: number): ReactNode => {
    switch (s.type) {
      /* ---------- HERO ---------- */
      case "hero": {
        const layout = s.layout || "split";
        const photo = resolveFileUrl(s.image_url);
        const secondary = s.secondary_label || (site.courses.length ? "Explore courses" : "");
        const proof = (light: boolean) => (
          <div className={`mt-10 flex flex-wrap items-center gap-x-8 gap-y-4 ${layout === "centered" ? "justify-center" : ""}`}>
            {site.toppers.length > 0 && (
              <div className="flex items-center gap-3">
                <div className="flex -space-x-3">
                  {site.toppers.slice(0, 4).map((t, j) => <Avatar key={j} name={t.name} photo={t.photo_url} className="h-10 w-10 text-xs" ring={light ? "ring-2 ring-white/80" : "ring-2 ring-white"} />)}
                </div>
                <div className={`text-sm ${light ? "text-white/85" : "text-slate-600"}`}>
                  <Stars n={5} />
                  <span className="mt-0.5 block">Loved by our toppers</span>
                </div>
              </div>
            )}
            {stats.slice(0, 2).map((st, j) => (
              <div key={j} className={`max-sm:hidden ${light ? "text-white" : "text-slate-900"}`}>
                <p className="text-2xl font-bold">{st.value}</p>
                <p className={`text-xs ${light ? "text-white/70" : "text-slate-500"}`}>{st.label}</p>
              </div>
            ))}
          </div>
        );
        const ctas = (light: boolean) => (
          <div className={`mt-9 flex flex-wrap gap-3 ${layout === "centered" ? "justify-center" : ""}`}>
            {primaryBtn(s.cta_label || "Start learning", registerHref, light)}
            {secondary && (
              <SiteLink preview={preview} href={site.courses.length ? "#courses" : loginHref} className={`inline-flex h-12 items-center gap-2 rounded-full px-7 text-[15px] font-semibold transition hover:-translate-y-0.5 ${light ? "text-white ring-1 ring-inset ring-white/50 hover:bg-white/10" : "bg-white text-slate-800 shadow ring-1 ring-slate-200 hover:shadow-md"}`}>
                <Play size={15} aria-hidden /> {secondary}
              </SiteLink>
            )}
          </div>
        );
        const badge = s.badge && (
          <p className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[13px] font-semibold ${layout === "split" ? "bg-[color-mix(in_srgb,var(--site)_10%,white)]" : "bg-white/15 text-white ring-1 ring-inset ring-white/30 backdrop-blur"}`} style={layout === "split" ? { color: "var(--site)" } : undefined}>
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:hidden" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" /></span>
            {s.badge}
          </p>
        );

        if (layout === "background") {
          return (
            <section className="relative isolate flex min-h-[86vh] items-center overflow-hidden text-white">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="" className="site-kenburns absolute inset-0 -z-20 h-full w-full object-cover" />
              ) : <div className="absolute inset-0 -z-20" style={{ background: "linear-gradient(135deg, color-mix(in srgb, var(--site) 70%, black), var(--site))" }} />}
              <div className="absolute inset-0 -z-10" style={{ background: "linear-gradient(100deg, color-mix(in srgb, var(--site) 92%, black) 0%, color-mix(in srgb, var(--site) 70%, transparent) 55%, rgba(0,0,0,0.15) 100%)" }} aria-hidden />
              <div className="mx-auto w-full max-w-7xl px-5 py-24 sm:px-8">
                <Reveal off={preview} className="max-w-2xl">
                  {badge}
                  <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">{s.title || `Learn with ${name}`}</h1>
                  {s.subtitle && <p className="mt-6 max-w-xl whitespace-pre-line text-lg leading-relaxed text-white/85">{s.subtitle}</p>}
                  {ctas(true)}
                  {proof(true)}
                </Reveal>
              </div>
            </section>
          );
        }

        if (layout === "centered") {
          return (
            <section className="relative isolate overflow-hidden text-white" style={{ background: "linear-gradient(135deg, color-mix(in srgb, var(--site) 85%, black) 0%, var(--site) 50%, color-mix(in srgb, var(--site) 60%, #8b5cf6) 100%)" }}>
              <div aria-hidden className="hero-grid absolute inset-0 -z-10 opacity-50" />
              <div aria-hidden className="absolute -left-32 top-10 -z-10 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
              <div aria-hidden className="absolute -right-32 bottom-0 -z-10 h-96 w-96 rounded-full bg-fuchsia-400/20 blur-3xl" />
              <div className="mx-auto max-w-4xl px-5 py-28 text-center sm:px-8 sm:py-36">
                <Reveal off={preview}>
                  {badge}
                  <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">{s.title || `Learn with ${name}`}</h1>
                  {s.subtitle && <p className="mx-auto mt-6 max-w-2xl whitespace-pre-line text-lg leading-relaxed text-white/80">{s.subtitle}</p>}
                  {ctas(true)}
                  {proof(true)}
                </Reveal>
              </div>
            </section>
          );
        }

        // split (default)
        return (
          <section className="relative isolate overflow-hidden bg-gradient-to-b from-[color-mix(in_srgb,var(--site)_7%,white)] to-white">
            <div aria-hidden className="absolute -right-40 -top-40 -z-10 h-[34rem] w-[34rem] rounded-full opacity-20 blur-3xl" style={{ background: "var(--site)" }} />
            <div aria-hidden className="absolute -left-20 bottom-0 -z-10 h-72 w-72 rounded-full bg-fuchsia-300/20 blur-3xl" />
            <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pb-28 lg:pt-20">
              <Reveal off={preview}>
                {badge}
                <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight text-slate-900 sm:text-[3.4rem]">
                  {s.title || `Learn with ${name}`}
                </h1>
                {s.subtitle && <p className="mt-6 max-w-xl whitespace-pre-line text-lg leading-relaxed text-slate-600">{s.subtitle}</p>}
                {ctas(false)}
                {proof(false)}
              </Reveal>
              <Reveal off={preview} delay={150} className="relative">
                {photo ? (
                  <div className="relative mx-auto max-w-xl">
                    <div aria-hidden className="absolute -inset-4 -z-10 rotate-3 rounded-[2.5rem] opacity-20" style={{ background: "var(--site)" }} />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo} alt="" className="aspect-[4/3.4] w-full rounded-[2rem] object-cover shadow-2xl" />
                    {stats[0] && (
                      <div className="site-float absolute -bottom-6 -left-4 flex items-center gap-3 rounded-2xl bg-white p-4 shadow-xl ring-1 ring-slate-100 sm:-left-8">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl text-white" style={{ background: "var(--site)" }}><GraduationCap size={22} aria-hidden /></span>
                        <span><span className="block text-xl font-bold text-slate-900">{stats[0].value}</span><span className="block text-xs text-slate-500">{stats[0].label}</span></span>
                      </div>
                    )}
                    {site.toppers[0] && (
                      <div className="site-float absolute -right-3 top-8 hidden items-center gap-3 rounded-2xl bg-white p-3 pr-4 shadow-xl ring-1 ring-slate-100 [animation-delay:-3s] sm:flex">
                        <Avatar name={site.toppers[0].name} photo={site.toppers[0].photo_url} className="h-10 w-10 text-xs" />
                        <span><span className="flex items-center gap-1 text-xs font-semibold text-amber-600"><Trophy size={12} aria-hidden /> Rank {site.toppers[0].rank || 1}</span><span className="block text-sm font-semibold text-slate-900">{site.toppers[0].name}</span></span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div aria-hidden className="relative mx-auto hidden max-w-md lg:block">
                    <div className="site-float rounded-3xl bg-white p-6 shadow-2xl ring-1 ring-slate-100">
                      <div className="flex items-center gap-3">
                        <span className="flex h-12 w-12 items-center justify-center rounded-2xl text-white" style={{ background: "var(--site)" }}><GraduationCap size={24} /></span>
                        <div>
                          <p className="font-semibold text-slate-900">{site.courses[0]?.title || "Your next course"}</p>
                          <p className="text-xs text-slate-500">Video lessons · Tests · Notes</p>
                        </div>
                      </div>
                      <div className="mt-5 h-2.5 rounded-full bg-slate-100"><div className="h-2.5 w-2/3 rounded-full" style={{ background: "var(--site)" }} /></div>
                      <p className="mt-2 text-xs text-slate-500">68% complete</p>
                      <div className="mt-5 grid grid-cols-3 gap-2 text-center">
                        {["Live class", "Mock test", "Notes"].map((x) => <div key={x} className="rounded-xl bg-slate-50 py-3 text-xs font-medium text-slate-600">{x}</div>)}
                      </div>
                    </div>
                    <div className="site-float -mt-6 ml-auto mr-[-1.5rem] w-56 rounded-2xl bg-white p-4 shadow-xl ring-1 ring-slate-100 [animation-delay:-3s]">
                      <p className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Trophy size={16} className="text-amber-500" /> Test score</p>
                      <p className="mt-1 text-3xl font-bold text-slate-900">92<span className="text-base text-slate-400"> / 100</span></p>
                    </div>
                  </div>
                )}
              </Reveal>
            </div>
          </section>
        );
      }

      /* ---------- STATS ---------- */
      case "stats": {
        const items = s.items ?? [];
        const afterHero = i === 1 && site.sections[0]?.type === "hero";
        return (
          <section className={`relative z-10 px-5 sm:px-8 ${afterHero ? "-mt-8 pb-8" : "py-14"}`}>
            <Reveal off={preview} className="mx-auto max-w-6xl">
              {s.title && <h2 className="mb-6 text-center text-2xl font-bold text-slate-900">{s.title}</h2>}
              <dl className={`grid overflow-hidden rounded-3xl bg-white shadow-[0_20px_60px_-20px_rgba(15,23,42,0.25)] ring-1 ring-slate-200/70 ${items.length >= 4 ? "grid-cols-2 md:grid-cols-4" : items.length === 3 ? "grid-cols-3" : items.length === 2 ? "grid-cols-2" : "grid-cols-1"}`}>
                {items.map((it, j) => (
                  <div key={j} className={`border-slate-100 px-2 py-5 text-center sm:p-7 ${items.length >= 4 ? "max-md:[&:nth-child(-n+2)]:border-b max-md:[&:nth-child(odd)]:border-r md:[&:not(:last-child)]:border-r" : "[&:not(:last-child)]:border-r"}`}>
                    <dd className="text-2xl font-extrabold tracking-tight sm:text-5xl" style={{ color: "var(--site)" }}><CountUp value={it.value || ""} off={preview} /></dd>
                    <dt className="mt-1 text-xs font-medium text-slate-600 sm:mt-2 sm:text-sm">{it.label}</dt>
                  </div>
                ))}
              </dl>
            </Reveal>
          </section>
        );
      }

      /* ---------- FEATURES ---------- */
      case "features":
        return (
          <section className="py-20 sm:py-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-8">
              {heading(s, "Why us")}
              <div className={`grid gap-6 sm:grid-cols-2 ${(s.items?.length ?? 0) % 3 === 0 ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
                {(s.items ?? []).map((it, j) => {
                  const Icon = ICONS[it.icon || ""] ?? FALLBACK_ICONS[j % FALLBACK_ICONS.length];
                  return (
                    <Reveal key={j} off={preview} delay={j * 90}>
                      <div className="group relative h-full overflow-hidden rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80 transition duration-300 hover:-translate-y-1.5 hover:shadow-xl sm:p-7">
                        <div aria-hidden className="absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-0 blur-2xl transition duration-500 group-hover:opacity-30" style={{ background: "var(--site)" }} />
                        <span className="flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-lg transition duration-300 group-hover:scale-110 group-hover:rotate-3" style={{ background: "linear-gradient(140deg, var(--site), color-mix(in srgb, var(--site) 60%, #8b5cf6))" }}>
                          <Icon size={26} aria-hidden />
                        </span>
                        <h3 className="mt-4 text-lg font-bold text-slate-900 sm:mt-6">{it.title}</h3>
                        <p className="mt-2 whitespace-pre-line leading-relaxed text-slate-600">{it.text}</p>
                      </div>
                    </Reveal>
                  );
                })}
              </div>
            </div>
          </section>
        );

      /* ---------- COURSES ---------- */
      case "courses": {
        const list = site.courses.slice(0, s.limit || 6);
        if (!list.length && !preview) return null;
        return (
          <section className="bg-slate-50 py-20 sm:py-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-8">
              {heading(s, "Courses")}
              {!list.length ? empty("No courses yet. Courses you add under Courses → Add Course appear here automatically.") : (
                <div className="grid grid-cols-1 justify-center gap-7 sm:grid-cols-[repeat(auto-fit,minmax(300px,380px))]">
                  {list.map((c, j) => {
                    const off = c.mrp > c.price && c.price > 0 ? Math.round((1 - c.price / c.mrp) * 100) : 0;
                    return (
                      <Reveal key={c.id} off={preview} delay={(j % 3) * 100}>
                        <article className="group flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200/80 transition duration-300 hover:-translate-y-1.5 hover:shadow-2xl">
                          <div className="relative aspect-[16/10] overflow-hidden">
                            {c.thumbnail_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={resolveFileUrl(c.thumbnail_url)} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
                            ) : (
                              <div className="flex h-full items-center justify-center" style={{ background: "linear-gradient(135deg, var(--site), color-mix(in srgb, var(--site) 55%, #8b5cf6))" }}>
                                <BookOpen size={44} className="text-white/90 transition duration-500 group-hover:scale-110" aria-hidden />
                              </div>
                            )}
                            {off > 0 && <span className="absolute left-4 top-4 rounded-full bg-emerald-500 px-3 py-1 text-xs font-bold text-white shadow">{off}% OFF</span>}
                            {c.validity_days ? <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white backdrop-blur"><Clock size={12} aria-hidden /> {c.validity_days} days</span> : null}
                          </div>
                          <div className="flex flex-1 flex-col p-6">
                            <h3 className="text-lg font-bold leading-snug text-slate-900">{c.title}</h3>
                            {c.description && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">{c.description.replace(/<[^>]*>/g, "")}</p>}
                            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                              <li className="flex items-center gap-1"><MonitorPlay size={13} aria-hidden /> Video lessons</li>
                              <li className="flex items-center gap-1"><ClipboardCheck size={13} aria-hidden /> Tests</li>
                            </ul>
                            <div className="mt-auto flex items-end justify-between gap-3 border-t border-slate-100 pt-5">
                              <div>
                                <span className="text-2xl font-extrabold text-slate-900">{formatPrice(c.price)}</span>
                                {c.mrp > c.price && <span className="ml-2 text-sm text-slate-400 line-through">{formatPrice(c.mrp)}</span>}
                              </div>
                              <SiteLink preview={preview} href={`${base}/login?next=${encodeURIComponent(`/learn/courses?course=${c.id}`)}`} className="inline-flex h-10 items-center gap-1.5 rounded-full px-5 text-sm font-semibold text-white shadow-md transition hover:brightness-110" style={{ background: "var(--site)" }}>
                                Enrol <ArrowRight size={14} aria-hidden />
                              </SiteLink>
                            </div>
                          </div>
                        </article>
                      </Reveal>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        );
      }

      /* ---------- TEACHERS ---------- */
      case "teachers":
        if (!teachers.length && !preview) return null;
        return (
          <section className="py-20 sm:py-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-8">
              {heading(s, "Our faculty")}
              {!teachers.length ? empty("No teachers yet. Teachers you add (with photos) under Teachers appear here automatically.") : (
                <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,200px))] justify-center gap-4 sm:grid-cols-[repeat(auto-fit,minmax(230px,290px))] sm:gap-7">
                  {teachers.map((t, j) => {
                    const photo = resolveFileUrl(t.photo_url);
                    return (
                      <Reveal key={j} off={preview} delay={(j % 4) * 90}>
                        <article className="group relative overflow-hidden rounded-3xl bg-slate-900 shadow-lg">
                          <div className="aspect-[4/5] overflow-hidden">
                            {photo ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={photo} alt={t.name} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-110" />
                            ) : (
                              <div className="flex h-full items-center justify-center text-4xl font-bold text-white/90 sm:text-6xl" style={{ background: "linear-gradient(160deg, var(--site), color-mix(in srgb, var(--site) 45%, #0f172a))" }}>{initials(t.name)}</div>
                            )}
                          </div>
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/95 via-slate-950/60 to-transparent p-4 pt-16 text-white sm:p-6 sm:pt-20">
                            <p className="text-base font-bold sm:text-lg">{t.name}</p>
                            <p className="text-sm font-medium text-white/80">{t.subject}</p>
                            {t.experience_years > 0 && <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold backdrop-blur"><Briefcase size={12} aria-hidden /> {t.experience_years}+ years experience</p>}
                            {t.tagline && <p className="mt-2 line-clamp-2 max-h-0 text-sm text-white/75 opacity-0 transition-all duration-500 group-hover:max-h-12 group-hover:opacity-100">{t.tagline}</p>}
                          </div>
                        </article>
                      </Reveal>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        );

      /* ---------- STEPS ---------- */
      case "steps": {
        const items = s.items ?? [];
        return (
          <section className="relative overflow-hidden py-20 text-white sm:py-28" style={{ background: "linear-gradient(135deg, color-mix(in srgb, var(--site) 85%, black), var(--site))" }}>
            <div aria-hidden className="hero-grid absolute inset-0 opacity-40" />
            <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
              {heading(s, "Getting started", { center: true, light: true })}
              <ol className={`relative grid gap-10 sm:grid-cols-2 ${items.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
                <span aria-hidden className="absolute left-0 right-0 top-8 hidden h-px bg-white/25 lg:block" />
                {items.map((it, j) => (
                  <Reveal key={j} off={preview} delay={j * 120}>
                    <li className="relative text-center">
                      <span className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-2xl font-extrabold shadow-xl" style={{ color: "var(--site)" }}>{j + 1}</span>
                      <h3 className="mt-6 text-lg font-bold">{it.title}</h3>
                      <p className="mx-auto mt-2 max-w-xs whitespace-pre-line text-white/75">{it.text}</p>
                    </li>
                  </Reveal>
                ))}
              </ol>
            </div>
          </section>
        );
      }

      /* ---------- VIDEO ---------- */
      case "video":
        if (!safeHttp(s.video_url) && !preview) return null;
        return (
          <section className="py-20 sm:py-28">
            <div className="mx-auto max-w-5xl px-5 sm:px-8">
              {heading(s, "Watch")}
              <Reveal off={preview}><VideoBlock url={s.video_url} title={s.title} preview={preview} /></Reveal>
            </div>
          </section>
        );

      /* ---------- ABOUT ---------- */
      case "about": {
        const photo = resolveFileUrl(s.image_url);
        return (
          <section className="bg-slate-50 py-20 sm:py-28">
            <div className={`mx-auto grid max-w-7xl items-center gap-14 px-5 sm:px-8 ${photo ? "lg:grid-cols-2" : ""}`}>
              {photo && (
                <Reveal off={preview} className="relative">
                  <div aria-hidden className="absolute -bottom-5 -left-5 h-2/3 w-2/3 rounded-[2rem] opacity-20" style={{ background: "var(--site)" }} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo} alt="" loading="lazy" className="relative aspect-[5/4] w-full rounded-[2rem] object-cover shadow-2xl" />
                  {stats[0] && (
                    <div className="absolute -right-3 -top-5 rounded-2xl p-5 text-white shadow-xl sm:-right-6" style={{ background: "var(--site)" }}>
                      <p className="text-3xl font-extrabold">{stats[0].value}</p>
                      <p className="text-xs text-white/80">{stats[0].label}</p>
                    </div>
                  )}
                </Reveal>
              )}
              <Reveal off={preview} delay={100} className={photo ? "" : "mx-auto max-w-3xl text-center"}>
                <Eyebrow>About us</Eyebrow>
                {s.title && <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{s.title}</h2>}
                {s.text && <p className="mt-5 whitespace-pre-line text-[16px] leading-relaxed text-slate-600">{s.text}</p>}
                <ul className={`mt-7 grid gap-3 sm:grid-cols-2 ${photo ? "" : "mx-auto max-w-xl text-left"}`}>
                  {["Experienced faculty", "Structured study plans", "Regular tests & feedback", "Learn on any device"].map((x) => (
                    <li key={x} className="flex items-center gap-2.5 font-medium text-slate-700"><CheckCircle2 size={19} style={{ color: "var(--site)" }} aria-hidden /> {x}</li>
                  ))}
                </ul>
                <div className={`mt-9 ${photo ? "" : "flex justify-center"}`}>{primaryBtn("Join us today")}</div>
              </Reveal>
            </div>
          </section>
        );
      }

      /* ---------- GALLERY ---------- */
      case "gallery": {
        const items = (s.items ?? []).filter((g) => g.image_url) as { image_url: string; caption: string }[];
        if (!items.length && !preview) return null;
        return (
          <section className="py-20 sm:py-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-8">
              {heading(s, "Gallery")}
              {!items.length ? empty("Upload photos of your classrooms, events and results in the editor to show them here.") : (
                <Reveal off={preview}><Gallery items={items} preview={preview} /></Reveal>
              )}
            </div>
          </section>
        );
      }

      /* ---------- TOPPERS ---------- */
      case "toppers": {
        if (!site.toppers.length && !preview) return null;
        const medal = (rank: number) => (rank === 1 ? "from-amber-300 to-amber-500" : rank === 2 ? "from-slate-200 to-slate-400" : rank === 3 ? "from-orange-300 to-orange-500" : "from-sky-300 to-sky-500");
        return (
          <section className="bg-gradient-to-b from-amber-50/60 to-white py-20 sm:py-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-8">
              {heading(s, "Our results")}
              {!site.toppers.length ? empty("No toppers yet. Add them (with photos) under Toppers & Reviews.") : (
                <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,200px))] justify-center gap-4 sm:grid-cols-[repeat(auto-fit,minmax(230px,290px))] sm:gap-7">
                  {site.toppers.map((t, j) => (
                    <Reveal key={j} off={preview} delay={(j % 4) * 90}>
                      <article className="group relative h-full rounded-3xl bg-white p-4 text-center shadow-sm ring-1 ring-amber-100 sm:p-7 transition duration-300 hover:-translate-y-1.5 hover:shadow-xl">
                        <div className="relative mx-auto w-fit">
                          <span className={`absolute -inset-1.5 rounded-full bg-gradient-to-br ${medal(t.rank)}`} aria-hidden />
                          <Avatar name={t.name} photo={t.photo_url} className="relative h-20 w-20 text-xl sm:h-24 sm:w-24 sm:text-2xl" ring="ring-4 ring-white" />
                          {t.rank ? (
                            <span className={`absolute -bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-gradient-to-br ${medal(t.rank)} px-3 py-1 text-xs font-extrabold text-white shadow`}>
                              <Trophy size={12} aria-hidden /> Rank {t.rank}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-6 text-base font-bold text-slate-900 sm:text-lg">{t.name}</p>
                        <p className="text-sm text-slate-500">{t.exam}</p>
                        {t.score ? <p className="mt-3 text-2xl font-extrabold" style={{ color: "var(--site)" }}>{t.score}{t.score <= 100 ? "%" : ""}</p> : null}
                      </article>
                    </Reveal>
                  ))}
                </div>
              )}
            </div>
          </section>
        );
      }

      /* ---------- TESTIMONIALS ---------- */
      case "testimonials":
        if (!site.testimonials.length && !preview) return null;
        return (
          <section className="bg-slate-50 py-20 sm:py-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-8">
              {heading(s, "Testimonials")}
              {!site.testimonials.length ? empty("No reviews yet. Add them under Toppers & Reviews.") : <TestimonialCarousel items={site.testimonials} preview={preview} />}
            </div>
          </section>
        );

      /* ---------- FAQ ---------- */
      case "faq":
        return (
          <section className="py-20 sm:py-28">
            <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[1fr_1.6fr]">
              <Reveal off={preview}>
                <Eyebrow>FAQ</Eyebrow>
                <h2 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{s.title || "Questions?"}</h2>
                <p className="mt-4 text-slate-600">Can&apos;t find your answer? We&apos;re happy to help.</p>
                {waHref && !preview ? (
                  <a href={waHref} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-emerald-600"><MessageCircle size={17} aria-hidden /> Ask on WhatsApp</a>
                ) : contact.phone ? (
                  <SiteLink preview={preview} href="#contact" className="mt-6 inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white shadow-md" style={{ background: "var(--site)" }}><Phone size={16} aria-hidden /> Contact us</SiteLink>
                ) : null}
              </Reveal>
              <Reveal off={preview} delay={100} className="space-y-3">
                {(s.items ?? []).map((it, j) => (
                  <details key={j} className="group rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200/80 transition open:shadow-md open:ring-[color-mix(in_srgb,var(--site)_35%,white)]" open={j === 0}>
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-semibold text-slate-900">
                      {it.q}
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 transition group-open:rotate-180 group-open:text-white group-open:[background:var(--site)]"><ChevronDown size={18} aria-hidden /></span>
                    </summary>
                    <p className="mt-3 whitespace-pre-line leading-relaxed text-slate-600">{it.a}</p>
                  </details>
                ))}
              </Reveal>
            </div>
          </section>
        );

      /* ---------- CTA ---------- */
      case "cta":
        return (
          <section className="px-5 py-16 sm:px-8">
            <Reveal off={preview} className="relative mx-auto max-w-6xl overflow-hidden rounded-[2.5rem] px-6 py-16 text-center text-white shadow-2xl sm:px-16" >
              <div className="absolute inset-0 -z-0" style={{ background: "linear-gradient(120deg, color-mix(in srgb, var(--site) 85%, black), var(--site) 50%, color-mix(in srgb, var(--site) 60%, #8b5cf6))" }} aria-hidden />
              <div aria-hidden className="hero-grid absolute inset-0 opacity-40" />
              <div aria-hidden className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
              <div className="relative">
                <Sparkles size={34} className="mx-auto text-white/80" aria-hidden />
                {s.title && <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-5xl">{s.title}</h2>}
                {s.text && <p className="mx-auto mt-5 max-w-xl whitespace-pre-line text-lg text-white/85">{s.text}</p>}
                <div className="mt-9 flex flex-wrap justify-center gap-3">
                  {primaryBtn(s.button_label || "Create account", registerHref, true)}
                  <SiteLink preview={preview} href={loginHref} className="inline-flex h-12 items-center rounded-full px-7 font-semibold text-white ring-1 ring-inset ring-white/50 transition hover:bg-white/10">Student login</SiteLink>
                </div>
              </div>
            </Reveal>
          </section>
        );

      /* ---------- CONTACT ---------- */
      case "contact": {
        const rows = [
          contact.phone && { icon: Phone, label: "Call us", value: contact.phone, href: `tel:${contact.phone.replace(/[^\d+]/g, "")}` },
          contact.email && { icon: Mail, label: "Email us", value: contact.email, href: `mailto:${contact.email}` },
          waHref && { icon: MessageCircle, label: "WhatsApp", value: contact.whatsapp, href: waHref },
          contact.address && { icon: MapPin, label: "Visit us", value: contact.address, href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.address)}` },
        ].filter(Boolean) as { icon: LucideIcon; label: string; value: string; href: string }[];
        if (!rows.length && !preview) return null;
        return (
          <section className="bg-slate-50 py-20 sm:py-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-8">
              {heading(s, "Get in touch")}
              {!rows.length ? empty("Add your phone, email and address in Account Settings to show them here.") : (
                <div className={`grid gap-8 ${contact.address ? "lg:grid-cols-[1fr_1.3fr]" : ""}`}>
                  <Reveal off={preview} className={`grid gap-4 ${contact.address ? "" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
                    {rows.map((r) => {
                      const Icon = r.icon;
                      const inner = (
                        <>
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-md" style={{ background: "var(--site)" }}><Icon size={21} aria-hidden /></span>
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">{r.label}</span>
                            <span className="mt-0.5 block break-words font-semibold text-slate-900">{r.value}</span>
                          </span>
                        </>
                      );
                      return !preview ? (
                        <a key={r.label} href={r.href} target={r.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" className="flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80 transition hover:-translate-y-0.5 hover:shadow-lg">{inner}</a>
                      ) : (
                        <div key={r.label} className="flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200/80">{inner}</div>
                      );
                    })}
                  </Reveal>
                  {contact.address && (
                    <Reveal off={preview} delay={100} className="min-h-[320px] overflow-hidden rounded-3xl bg-slate-200 shadow-lg ring-1 ring-slate-200">
                      {preview ? (
                        <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-2 text-slate-500"><MapPin size={32} aria-hidden /><span className="text-sm">Map of your address appears here</span></div>
                      ) : (
                        <iframe
                          title={`Map: ${contact.address}`}
                          src={`https://www.google.com/maps?q=${encodeURIComponent(contact.address)}&output=embed`}
                          className="h-full min-h-[320px] w-full border-0"
                          loading="lazy"
                          referrerPolicy="no-referrer-when-downgrade"
                        />
                      )}
                    </Reveal>
                  )}
                </div>
              )}
            </div>
          </section>
        );
      }
      default:
        return null;
    }
  };

  const brand = (light = false) => (
    <SiteLink preview={preview} href={base} className="flex min-w-0 items-center gap-2.5">
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt={`${name} logo`} className="h-10 w-10 rounded-xl object-contain" />
      ) : (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white shadow-md" style={{ background: "linear-gradient(140deg, var(--site), color-mix(in srgb, var(--site) 60%, #8b5cf6))" }}>{initials(name)}</span>
      )}
      <span className={`truncate text-[17px] font-extrabold tracking-tight ${light ? "text-white" : "text-slate-900"}`}>{name}</span>
    </SiteLink>
  );

  return (
    <div style={style} className="min-h-screen bg-white font-sans text-slate-900 antialiased">
      {announcement && (
        <div className="relative z-40 px-4 py-2.5 text-center text-[13px] font-medium text-white" style={{ background: "linear-gradient(90deg, color-mix(in srgb, var(--site) 80%, black), var(--site))" }}>
          <Sparkles size={13} className="-mt-0.5 mr-1.5 inline" aria-hidden />{announcement}
        </div>
      )}

      <header className={`${preview ? "relative" : "sticky top-0"} z-30 transition-all duration-300 ${scrolled ? "bg-white/90 shadow-[0_8px_30px_-12px_rgba(15,23,42,0.18)] backdrop-blur-xl" : "bg-white/70 backdrop-blur"}`}>
        <div className={`mx-auto flex max-w-7xl items-center gap-4 px-5 transition-all duration-300 sm:px-8 ${scrolled ? "h-16" : "h-20"}`}>
          {brand()}
          <nav className="ml-8 hidden items-center gap-1 text-[14.5px] font-medium text-slate-600 lg:flex" aria-label="Sections">
            {NAV.map((n) => (
              <SiteLink key={n.id} preview={preview} href={`#${n.id}`} className="rounded-full px-3.5 py-2 transition hover:bg-slate-100 hover:text-slate-900">{n.label}</SiteLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <SiteLink preview={preview} href={loginHref} className="hidden h-10 items-center rounded-full px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 sm:inline-flex">Student login</SiteLink>
            <SiteLink preview={preview} href={registerHref} className="inline-flex h-10 items-center rounded-full px-5 text-sm font-semibold text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg" style={{ background: "var(--site)" }}>
              Join now
            </SiteLink>
            {!preview && (
              <button type="button" onClick={() => setMenu(true)} className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 lg:hidden" aria-label="Open menu" aria-expanded={menu}>
                <Menu size={22} />
              </button>
            )}
          </div>
        </div>
      </header>

      {menu && !preview && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" className="app-fade absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setMenu(false)} aria-label="Close menu" />
          <div className="app-sheet absolute inset-x-0 top-0 rounded-b-3xl bg-white p-5 shadow-2xl [animation-name:app-fade-in]">
            <div className="flex items-center justify-between">{brand()}<button type="button" onClick={() => setMenu(false)} className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100" aria-label="Close menu"><X size={20} /></button></div>
            <nav className="mt-6 grid gap-1" aria-label="Sections">
              {NAV.map((n) => <a key={n.id} href={`#${n.id}`} onClick={() => setMenu(false)} className="rounded-2xl px-4 py-3.5 text-[17px] font-semibold text-slate-800 active:bg-slate-100">{n.label}</a>)}
            </nav>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Link href={loginHref} className="flex h-12 items-center justify-center rounded-full font-semibold text-slate-800 ring-1 ring-slate-300">Student login</Link>
              <Link href={registerHref} className="flex h-12 items-center justify-center rounded-full font-semibold text-white" style={{ background: "var(--site)" }}>Join now</Link>
            </div>
          </div>
        </div>
      )}

      <main>{site.sections.map((s, i) => { const node = render(s, i); return node ? wrap(s, i, node) : null; })}</main>

      <footer className="bg-slate-950 text-slate-400">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            {brand(true)}
            <p className="mt-5 max-w-xs text-sm leading-relaxed">Quality coaching with expert teachers, live classes, notes and test series — all in one place.</p>
            <div className="mt-6 flex gap-3">
              {insta && !preview && <a href={insta} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"><Instagram size={18} /></a>}
              {yt && !preview && <a href={yt} target="_blank" rel="noopener noreferrer" aria-label="YouTube" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"><Youtube size={18} /></a>}
              {waHref && !preview && <a href={waHref} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"><MessageCircle size={18} /></a>}
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-white">Explore</p>
            <ul className="mt-5 space-y-3 text-sm">
              {NAV.map((n) => <li key={n.id}><SiteLink preview={preview} href={`#${n.id}`} className="transition hover:text-white">{n.label}</SiteLink></li>)}
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-white">Students</p>
            <ul className="mt-5 space-y-3 text-sm">
              <li><SiteLink preview={preview} href={loginHref} className="transition hover:text-white">Student login</SiteLink></li>
              <li><SiteLink preview={preview} href={registerHref} className="transition hover:text-white">Create account</SiteLink></li>
              <li><SiteLink preview={preview} href={`${loginHref}?next=${encodeURIComponent("/learn/tests")}`} className="transition hover:text-white">Practice tests</SiteLink></li>
            </ul>
          </div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-white">Contact</p>
            <ul className="mt-5 space-y-3 text-sm">
              {contact.phone && <li className="flex items-start gap-2.5"><Phone size={16} className="mt-0.5 shrink-0" aria-hidden /> {contact.phone}</li>}
              {contact.email && <li className="flex items-start gap-2.5 break-all"><Mail size={16} className="mt-0.5 shrink-0" aria-hidden /> {contact.email}</li>}
              {contact.address && <li className="flex items-start gap-2.5"><MapPin size={16} className="mt-0.5 shrink-0" aria-hidden /> {contact.address}</li>}
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-xs sm:px-8">
            <p>© {new Date().getFullYear()} {name}. All rights reserved.</p>
            <p>Powered by <span className="font-semibold text-slate-300">TeachNest</span></p>
          </div>
        </div>
      </footer>

      {waHref && !preview && (
        <a href={waHref} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp" className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-2xl transition hover:scale-110">
          <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400 opacity-40 motion-reduce:hidden" aria-hidden />
          <MessageCircle size={26} className="relative" />
        </a>
      )}
    </div>
  );
}
