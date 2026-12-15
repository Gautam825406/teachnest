"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown, ArrowUp, Check, ExternalLink, Eye, EyeOff, Globe, GripVertical, ImagePlus, Loader2, Palette, Plus, Save, Settings2, Trash2, X,
} from "lucide-react";
import { ApiError, apiFetch, resolveFileUrl, uploadFile } from "@/lib/api";
import { Button, ErrorBox, Input, Loading, Textarea } from "@/components/ui";
import SiteRenderer from "@/components/site/SiteRenderer";
import { FEATURE_ICON_NAMES, SECTION_META, newSection, type AdminSite, type HeroLayout, type SectionType, type SiteSection, type SiteTheme } from "@/lib/site";

/* Which plain fields each section type shows in the editor (items are handled separately). */
type FieldKey = "layout" | "badge" | "title" | "subtitle" | "text" | "cta_label" | "secondary_label" | "button_label" | "image_url" | "video_url" | "limit";
const FIELDS: Record<SectionType, FieldKey[]> = {
  hero: ["layout", "badge", "title", "subtitle", "cta_label", "secondary_label", "image_url"],
  stats: ["title"],
  features: ["title", "subtitle"],
  courses: ["title", "subtitle", "limit"],
  teachers: ["title", "subtitle"],
  steps: ["title", "subtitle"],
  video: ["title", "subtitle", "video_url"],
  about: ["title", "text", "image_url"],
  gallery: ["title", "subtitle"],
  toppers: ["title", "subtitle"],
  testimonials: ["title", "subtitle"],
  faq: ["title"],
  cta: ["title", "text", "button_label"],
  contact: ["title", "subtitle"],
};
const FIELD_LABEL: Record<FieldKey, string> = {
  layout: "Layout", badge: "Small badge above the headline (optional)", title: "Heading", subtitle: "Sub-heading", text: "Text",
  cta_label: "Main button text", secondary_label: "Second button text (optional)", button_label: "Button text", image_url: "Image",
  video_url: "YouTube link", limit: "How many courses to show",
};
const HERO_LAYOUTS: { key: HeroLayout; label: string; hint: string }[] = [
  { key: "split", label: "Text + photo", hint: "Headline on the left, photo on the right" },
  { key: "background", label: "Full photo", hint: "Your photo fills the banner behind the text" },
  { key: "centered", label: "Centred", hint: "Centred headline on your brand colour" },
];
const ICON_LABEL: Record<string, string> = {
  award: "Award", video: "Video", test: "Test", chat: "Chat", book: "Book", star: "Star", users: "People", trophy: "Trophy", clock: "Clock", target: "Target", phone: "Mobile", shield: "Shield",
};
const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif";
const AUTO_NOTE: Partial<Record<SectionType, string>> = {
  courses: "Filled automatically from your courses that are set to “Show in app”.",
  teachers: "Filled automatically from active teachers under Teachers. Add a photo to each teacher for the best look.",
  toppers: "Filled automatically from Toppers & Reviews. Add photos there.",
  testimonials: "Filled automatically from the reviews in Toppers & Reviews. Add photos there.",
  contact: "Phone, email, address and social links come from Account Settings.",
};
const COLOR_PRESETS = ["#2f3f6e", "#1d4ed8", "#0f766e", "#15803d", "#b45309", "#be123c", "#7c3aed", "#0f172a"];
const ADDABLE = (Object.keys(SECTION_META) as SectionType[]).filter((t) => t !== "hero");

const clientId = () => `n${Math.random().toString(36).slice(2, 10)}`;
const snapshot = (s: { slug: string; published: boolean; theme: SiteTheme; sections: SiteSection[] }) => JSON.stringify(s);

function ImageField({ value, onChange, label, hint }: { value: string; onChange: (v: string) => void; label: string; hint?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function pick(file?: File) {
    if (!file) return;
    if (!IMAGE_ACCEPT.split(",").includes(file.type)) { setError("Choose a JPG, PNG, WebP or GIF image."); return; }
    setBusy(true); setError(null);
    try { onChange((await uploadFile(file)).url); } catch (e) { setError(e instanceof Error ? e.message : "Upload failed."); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  const src = resolveFileUrl(value);
  return (
    <div>
      <span className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-stone-300">{label}</span>
      <div className="flex items-center gap-3">
        <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-stone-300 bg-stone-50 dark:border-stone-700 dark:bg-stone-800">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="" className="h-full w-full object-contain" />
          ) : <ImagePlus size={18} className="text-stone-400" aria-hidden />}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => input.current?.click()} disabled={busy}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} {value ? "Replace" : "Upload"}
          </Button>
          {value && <Button type="button" variant="ghost" onClick={() => onChange("")}>Remove</Button>}
        </div>
        <input ref={input} type="file" accept={IMAGE_ACCEPT} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      {hint && <p className="mt-1.5 text-xs text-stone-500">{hint}</p>}
      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
    </div>
  );
}

function SectionEditor({ section, onChange }: { section: SiteSection; onChange: (s: SiteSection) => void }) {
  const meta = SECTION_META[section.type];
  const set = (patch: Partial<SiteSection>) => onChange({ ...section, ...patch });
  const items = section.items || [];
  const maxItems = meta.maxItems ?? 20;
  const setItem = (i: number, key: string, value: string) => set({ items: items.map((it, j) => (j === i ? { ...it, [key]: value } : it)) });
  const moveItem = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set({ items: next });
  };

  return (
    <div className="space-y-4">
      {AUTO_NOTE[section.type] && (
        <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-800 dark:bg-sky-950/40 dark:text-sky-200">{AUTO_NOTE[section.type]}</p>
      )}
      {FIELDS[section.type].map((key) => {
        if (key === "image_url") {
          const heroLabel = section.layout === "background" ? "Background photo" : section.layout === "centered" ? "Photo (not used in this layout)" : "Side photo (optional)";
          return <ImageField key={key} label={section.type === "hero" ? heroLabel : "Photo (optional)"} hint="Wide photos (at least 1600px across) look sharpest." value={section.image_url || ""} onChange={(v) => set({ image_url: v })} />;
        }
        if (key === "layout") {
          const cur = section.layout || "split";
          return (
            <div key={key}>
              <span className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-stone-300">{FIELD_LABEL.layout}</span>
              <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Hero layout">
                {HERO_LAYOUTS.map((l) => (
                  <button
                    key={l.key}
                    type="button"
                    role="radio"
                    aria-checked={cur === l.key}
                    title={l.hint}
                    onClick={() => set({ layout: l.key })}
                    className={`rounded-lg border px-2 py-2 text-center text-xs font-medium transition ${cur === l.key ? "border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-950/40 dark:text-brand-200" : "border-stone-200 text-stone-600 hover:border-stone-400 dark:border-stone-700 dark:text-stone-300"}`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-stone-500">{HERO_LAYOUTS.find((l) => l.key === cur)?.hint}</p>
            </div>
          );
        }
        if (key === "video_url") {
          return (
            <label key={key} className="block">
              <span className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-stone-300">{FIELD_LABEL.video_url}</span>
              <Input type="url" maxLength={1024} placeholder="https://www.youtube.com/watch?v=..." value={section.video_url || ""} onChange={(e) => set({ video_url: e.target.value.trim() })} />
            </label>
          );
        }
        if (key === "limit") {
          return (
            <label key={key} className="block">
              <span className="mb-1.5 block text-xs font-medium text-stone-600 dark:text-stone-300">{FIELD_LABEL.limit}</span>
              <Input type="number" min={1} max={12} value={section.limit ?? 6} onChange={(e) => set({ limit: Math.max(1, Math.min(12, Number(e.target.value) || 1)) })} className="w-28" />
            </label>
          );
        }
        const long = key === "text" || (key === "subtitle" && section.type === "hero");
        const value = (section[key] as string | undefined) ?? "";
        const max = key === "text" ? 4000 : 200;
        return (
          <label key={key} className="block">
            <span className="mb-1.5 flex justify-between text-xs font-medium text-stone-600 dark:text-stone-300">
              {FIELD_LABEL[key]}
              {long && <span className="font-normal text-stone-400">{value.length}/{max}</span>}
            </span>
            {long
              ? <Textarea rows={key === "text" ? 6 : 3} maxLength={max} value={value} onChange={(e) => set({ [key]: e.target.value })} />
              : <Input maxLength={max} value={value} onChange={(e) => set({ [key]: e.target.value })} />}
          </label>
        );
      })}

      {meta.items && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-stone-600 dark:text-stone-300">{section.type === "gallery" ? "Photos" : "Items"} ({items.length}/{maxItems})</span>
            <Button
              type="button"
              variant="secondary"
              disabled={items.length >= maxItems}
              onClick={() => set({ items: [...items, Object.fromEntries(meta.items!.map((f) => [f.key, ""]))] })}
            >
              <Plus size={14} /> {section.type === "gallery" ? "Add photo" : "Add item"}
            </Button>
          </div>
          <ol className="space-y-2">
            {items.map((it, i) => (
              <li key={i} className="rounded-lg border border-stone-200 bg-stone-50/60 p-3 dark:border-stone-700 dark:bg-stone-800/40">
                <div className="mb-2 flex items-center gap-1">
                  <span className="mr-auto text-xs font-semibold text-stone-500">#{i + 1}</span>
                  <button type="button" className="rounded p-1 text-stone-500 hover:bg-stone-200 disabled:opacity-30 dark:hover:bg-stone-700" disabled={i === 0} onClick={() => moveItem(i, -1)} aria-label={`Move item ${i + 1} up`}><ArrowUp size={14} /></button>
                  <button type="button" className="rounded p-1 text-stone-500 hover:bg-stone-200 disabled:opacity-30 dark:hover:bg-stone-700" disabled={i === items.length - 1} onClick={() => moveItem(i, 1)} aria-label={`Move item ${i + 1} down`}><ArrowDown size={14} /></button>
                  <button type="button" className="rounded p-1 text-stone-500 hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-950" onClick={() => set({ items: items.filter((_, j) => j !== i) })} aria-label={`Remove item ${i + 1}`}><X size={14} /></button>
                </div>
                <div className="space-y-2">
                  {meta.items!.map((f) => f.image ? (
                    <ImageField key={f.key} label={f.label} value={it[f.key] || ""} onChange={(v) => setItem(i, f.key, v)} />
                  ) : f.icon ? (
                    <div key={f.key}>
                      <span className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-300">{f.label}</span>
                      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={`Icon for item ${i + 1}`}>
                        {FEATURE_ICON_NAMES.map((n) => (
                          <button
                            key={n}
                            type="button"
                            role="radio"
                            aria-checked={(it[f.key] || "") === n}
                            onClick={() => setItem(i, f.key, n)}
                            className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${(it[f.key] || "") === n ? "border-brand-600 bg-brand-600 text-white" : "border-stone-200 bg-white text-stone-600 hover:border-stone-400 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300"}`}
                          >
                            {ICON_LABEL[n]}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <label key={f.key} className="block">
                      <span className="sr-only">{f.label}</span>
                      {f.long
                        ? <Textarea rows={2} placeholder={f.label} maxLength={4000} value={it[f.key] || ""} onChange={(e) => setItem(i, f.key, e.target.value)} />
                        : <Input placeholder={f.label} maxLength={200} value={it[f.key] || ""} onChange={(e) => setItem(i, f.key, e.target.value)} />}
                    </label>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export default function WebsiteEditorPage() {
  const [site, setSite] = useState<AdminSite | null>(null);
  const [sections, setSections] = useState<SiteSection[]>([]);
  const [theme, setTheme] = useState<SiteTheme>({ primary_color: "#2f3f6e", logo_url: "" });
  const [slug, setSlug] = useState("");
  const [published, setPublished] = useState(true);
  const [saved, setSaved] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<"sections" | "settings">("sections");
  // Phones and tablets show the editor OR the preview; wide screens show both.
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function apply(s: AdminSite) {
    setSite(s);
    setSections(s.sections);
    setTheme(s.theme);
    setSlug(s.slug);
    setPublished(s.published);
    setSaved(snapshot({ slug: s.slug, published: s.published, theme: s.theme, sections: s.sections }));
    setSelected((cur) => (cur && s.sections.some((x) => x.id === cur) ? cur : s.sections[0]?.id ?? null));
  }

  useEffect(() => {
    apiFetch<AdminSite>("/site").then(apply).catch((e) => setError(e instanceof Error ? e.message : "Could not load your website."));
  }, []);

  const dirty = site !== null && snapshot({ slug, published, theme, sections }) !== saved;

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const preview = useMemo(() => (site ? { ...site.preview, slug, theme, sections } : null), [site, slug, theme, sections]);
  const current = sections.find((s) => s.id === selected) || null;

  function update(next: SiteSection) {
    setSections((list) => list.map((s) => (s.id === next.id ? next : s)));
  }
  function move(i: number, d: -1 | 1) {
    setSections((list) => {
      const next = [...list];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      return next;
    });
  }
  function add(type: SectionType) {
    const s = { ...newSection(type), id: clientId() };
    setSections((list) => [...list, s]);
    setSelected(s.id);
    setAdding(false);
    setTab("sections");
  }
  function remove(s: SiteSection) {
    if (!window.confirm(`Remove the “${s.title || SECTION_META[s.type].label}” section? You can undo by leaving without saving.`)) return;
    setSections((list) => list.filter((x) => x.id !== s.id));
    if (selected === s.id) setSelected(sections[0]?.id ?? null);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch<AdminSite>("/site", { method: "PUT", body: JSON.stringify({ slug: slug.trim().toLowerCase(), published, theme, sections }) });
      apply(res);
      setToast("Website saved");
      window.setTimeout(() => setToast(null), 2500);
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  if (error && !site) return <ErrorBox message={error} />;
  if (!site || !preview) return <Loading label="Loading your website..." />;

  const liveUrl = `/s/${site.slug}`;
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div className="space-y-4">
      {/* Top bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto min-w-0">
          <h1 className="flex items-center gap-2 text-xl font-semibold text-stone-900 max-lg:sr-only dark:text-stone-50"><Globe size={20} className="text-brand-700 dark:text-brand-300" /> Website</h1>
          <p className="mt-0.5 truncate text-sm text-stone-500 dark:text-stone-400">
            Your public page and student login.{" "}
            {site.published ? (
              <a href={liveUrl} target="_blank" rel="noreferrer" className="font-medium text-brand-700 hover:underline dark:text-brand-300">{origin}{liveUrl}</a>
            ) : <span className="font-medium text-amber-700 dark:text-amber-400">Not published — visitors can&apos;t see it.</span>}
          </p>
        </div>
        {dirty && <span className="text-xs font-medium text-amber-700 max-lg:hidden dark:text-amber-400">Unsaved changes</span>}
        {dirty && <Button variant="ghost" className="max-lg:hidden" onClick={() => site && apply(site)} disabled={saving}>Discard</Button>}
        <a href={liveUrl} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 text-sm font-medium text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800">
          <ExternalLink size={14} /> View site
        </a>
        <Button className="max-lg:hidden" onClick={save} disabled={saving || !dirty}>
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {saving ? "Saving..." : "Save changes"}
        </Button>
      </div>

      {/* Phones: floating save bar above the bottom tabs while there are unsaved edits */}
      {dirty && (
        <div className="app-sheet fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex items-center gap-2 rounded-2xl bg-stone-900 p-2 pl-4 text-white shadow-2xl dark:bg-white dark:text-stone-900 lg:hidden" role="region" aria-label="Unsaved changes">
          <span className="mr-auto text-sm font-medium">Unsaved changes</span>
          <button type="button" className="tap h-10 rounded-xl px-3 text-sm font-medium text-white/80 dark:text-stone-600" onClick={() => site && apply(site)} disabled={saving}>Discard</button>
          <button type="button" className="tap inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-stone-900 disabled:opacity-60 dark:bg-stone-900 dark:text-white" onClick={save} disabled={saving}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} {saving ? "Saving..." : "Save"}
          </button>
        </div>
      )}

      {error && <ErrorBox message={error} />}
      {toast && (
        <p role="status" className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-50 lg:bottom-6 lg:right-6 flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg dark:bg-white dark:text-stone-900">
          <Check size={16} /> {toast}
        </p>
      )}

      {/* Edit / Preview switch (below xl) */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 bg-stone-50/95 px-4 py-2 backdrop-blur dark:bg-stone-950/95 sm:-mx-6 sm:px-6 lg:top-14 xl:hidden">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-200/70 p-1 dark:bg-stone-800" role="tablist" aria-label="Editor view">
          {([["edit", "Edit", Settings2], ["preview", "Preview", Eye]] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={view === key}
              onClick={() => { setView(key); window.scrollTo({ top: 0 }); }}
              className={`tap inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition ${view === key ? "bg-white text-stone-900 shadow-sm dark:bg-stone-900 dark:text-stone-50" : "text-stone-600 dark:text-stone-400"}`}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
        {/* Editor panel */}
        <div className={`space-y-4 xl:block xl:max-h-[calc(100vh-11rem)] xl:overflow-y-auto xl:pr-1 ${view === "edit" ? "" : "hidden"}`}>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1 dark:bg-stone-800" role="tablist">
            {([["sections", "Sections", GripVertical], ["settings", "Brand & address", Settings2]] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition ${tab === key ? "bg-white text-stone-900 shadow-sm dark:bg-stone-900 dark:text-stone-50" : "text-stone-500 hover:text-stone-800 dark:text-stone-400"}`}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>

          {tab === "sections" ? (
            <>
              <div className="rounded-xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
                <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                  {sections.map((s, i) => {
                    const active = s.id === selected;
                    return (
                      <li key={s.id} className={`flex items-center gap-1 px-2 py-1.5 ${active ? "bg-brand-50 dark:bg-brand-950/40" : ""}`}>
                        <button type="button" onClick={() => setSelected(s.id!)} className="min-w-0 flex-1 rounded-md px-2 py-1.5 text-left">
                          <span className={`block truncate text-sm font-medium ${s.visible ? "text-stone-900 dark:text-stone-100" : "text-stone-400 line-through"}`}>{SECTION_META[s.type].label}</span>
                          {s.title && <span className="block truncate text-xs text-stone-500">{s.title}</span>}
                        </button>
                        {s.type !== "hero" && (
                          <>
                            <button type="button" className="rounded p-1.5 text-stone-500 hover:bg-stone-100 disabled:opacity-30 dark:hover:bg-stone-800" disabled={i <= 1} onClick={() => move(i, -1)} aria-label={`Move ${SECTION_META[s.type].label} up`} title="Move up"><ArrowUp size={14} /></button>
                            <button type="button" className="rounded p-1.5 text-stone-500 hover:bg-stone-100 disabled:opacity-30 dark:hover:bg-stone-800" disabled={i === sections.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${SECTION_META[s.type].label} down`} title="Move down"><ArrowDown size={14} /></button>
                          </>
                        )}
                        <button type="button" className="rounded p-1.5 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800" onClick={() => update({ ...s, visible: !s.visible })} aria-label={s.visible ? `Hide ${SECTION_META[s.type].label}` : `Show ${SECTION_META[s.type].label}`} title={s.visible ? "Hide" : "Show"}>
                          {s.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                        </button>
                        {s.type !== "hero" && (
                          <button type="button" className="rounded p-1.5 text-stone-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950" onClick={() => remove(s)} aria-label={`Remove ${SECTION_META[s.type].label}`} title="Remove"><Trash2 size={14} /></button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <div className="border-t border-stone-100 p-2 dark:border-stone-800">
                  {adding ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      {ADDABLE.map((t) => (
                        <button key={t} type="button" onClick={() => add(t)} className="rounded-lg border border-stone-200 px-2.5 py-2 text-left hover:border-brand-400 hover:bg-brand-50 dark:border-stone-700 dark:hover:bg-brand-950/40">
                          <span className="block text-[13px] font-medium text-stone-900 dark:text-stone-100">{SECTION_META[t].label}</span>
                          <span className="block text-[11px] leading-snug text-stone-500">{SECTION_META[t].description}</span>
                        </button>
                      ))}
                      <button type="button" onClick={() => setAdding(false)} className="col-span-2 py-1.5 text-xs font-medium text-stone-500 hover:text-stone-800">Cancel</button>
                    </div>
                  ) : (
                    <Button type="button" variant="ghost" className="w-full" onClick={() => setAdding(true)} disabled={sections.length >= 30}><Plus size={14} /> Add section</Button>
                  )}
                </div>
              </div>

              {current && (
                <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
                  <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-50">{SECTION_META[current.type].label}</h2>
                  <p className="mb-4 text-xs text-stone-500">{SECTION_META[current.type].description}</p>
                  <SectionEditor key={current.id} section={current} onChange={update} />
                </div>
              )}
            </>
          ) : (
            <div className="space-y-5 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
              <label className="flex cursor-pointer items-start justify-between gap-3">
                <span>
                  <span className="block text-sm font-semibold text-stone-900 dark:text-stone-50">Published</span>
                  <span className="block text-xs text-stone-500">When off, the page and student login show “not found”.</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={published}
                  onClick={() => setPublished(!published)}
                  className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition ${published ? "bg-brand-700" : "bg-stone-300 dark:bg-stone-600"}`}
                >
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${published ? "left-[22px]" : "left-0.5"}`} />
                </button>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-sm font-semibold text-stone-900 dark:text-stone-50">Web address</span>
                <div className="flex">
                  <span className="inline-flex items-center rounded-l-lg border border-r-0 border-stone-300 bg-stone-50 px-2.5 text-xs text-stone-500 dark:border-stone-700 dark:bg-stone-800">/s/</span>
                  <Input className="rounded-l-none" value={slug} maxLength={50} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} />
                </div>
                <span className="mt-1 block text-xs text-stone-500">Lowercase letters, numbers and hyphens. Changing it breaks links you&apos;ve already shared.</span>
              </label>

              <div>
                <span className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-stone-900 dark:text-stone-50"><Palette size={14} /> Brand colour</span>
                <div className="flex flex-wrap items-center gap-2">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setTheme({ ...theme, primary_color: c })}
                      className={`flex h-8 w-8 items-center justify-center rounded-full ring-offset-2 transition dark:ring-offset-stone-900 ${theme.primary_color === c ? "ring-2 ring-stone-900 dark:ring-white" : "hover:scale-110"}`}
                      style={{ background: c }}
                      aria-label={`Use colour ${c}`}
                      aria-pressed={theme.primary_color === c}
                    >
                      {theme.primary_color === c && <Check size={14} className="text-white" />}
                    </button>
                  ))}
                  <label className="relative flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-stone-400" title="Custom colour">
                    <Plus size={14} className="text-stone-500" />
                    <input type="color" value={theme.primary_color} onChange={(e) => setTheme({ ...theme, primary_color: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Pick a custom colour" />
                  </label>
                  <Input
                    className="w-28 font-mono text-xs"
                    value={theme.primary_color}
                    maxLength={7}
                    onChange={(e) => setTheme({ ...theme, primary_color: e.target.value.trim() })}
                    aria-label="Colour hex code"
                  />
                </div>
              </div>

              <ImageField label="Logo" value={theme.logo_url} onChange={(v) => setTheme({ ...theme, logo_url: v })} />

              <label className="block">
                <span className="mb-1.5 flex justify-between text-sm font-semibold text-stone-900 dark:text-stone-50">
                  Announcement bar
                  <span className="text-xs font-normal text-stone-400">{(theme.announcement || "").length}/200</span>
                </span>
                <Input maxLength={200} placeholder="e.g. Admissions open for the 2027 batch — 20% off till 31 Jan" value={theme.announcement || ""} onChange={(e) => setTheme({ ...theme, announcement: e.target.value })} />
                <span className="mt-1 block text-xs text-stone-500">A thin strip at the very top of your site. Leave empty to hide it.</span>
              </label>

              <div className="rounded-lg bg-stone-50 p-3 text-xs text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                <p className="font-semibold text-stone-800 dark:text-stone-100">Share with students</p>
                <p className="mt-1">Website: <span className="font-mono">{origin}/s/{site.slug}</span></p>
                <p>Student login: <span className="font-mono">{origin}/s/{site.slug}/login</span></p>
              </div>
            </div>
          )}
        </div>

        {/* Live preview */}
        <div className={`overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm dark:border-stone-800 xl:block ${view === "preview" ? "" : "hidden"}`}>
          <div className="flex items-center gap-2 border-b border-stone-200 bg-stone-50 px-3 py-2 dark:border-stone-800 dark:bg-stone-900">
            <span className="flex gap-1.5" aria-hidden><span className="h-2.5 w-2.5 rounded-full bg-stone-300" /><span className="h-2.5 w-2.5 rounded-full bg-stone-300" /><span className="h-2.5 w-2.5 rounded-full bg-stone-300" /></span>
            <span className="mx-auto truncate rounded-md bg-white px-3 py-0.5 font-mono text-[11px] text-stone-500 dark:bg-stone-800">{origin}/s/{slug || site.slug}</span>
            <span className="hidden text-[11px] font-medium text-stone-500 sm:inline">Live preview · click a section to edit</span>
          </div>
          <div className="xl:max-h-[calc(100vh-14rem)] xl:overflow-y-auto">
            <SiteRenderer
              site={preview}
              base={`/s/${site.slug}`}
              preview
              selectedId={selected}
              onSelect={(id) => { setSelected(id); setTab("sections"); setView("edit"); }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
