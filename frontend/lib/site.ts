/* Institute public website + student portal client.
 * Students use their own token (tn_student_token), separate from the admin
 * panel's cw_token, so an admin and a student can be signed in side by side. */
import { API_BASE, ApiError } from "@/lib/api";

export type SectionType =
  | "hero" | "stats" | "features" | "about" | "courses" | "teachers" | "steps"
  | "video" | "gallery" | "toppers" | "testimonials" | "faq" | "cta" | "contact";

export type HeroLayout = "split" | "background" | "centered";

export interface SiteSection {
  id?: string;
  type: SectionType;
  visible: boolean;
  title?: string;
  subtitle?: string;
  text?: string;
  cta_label?: string;
  button_label?: string;
  badge?: string;
  secondary_label?: string;
  layout?: HeroLayout;
  image_url?: string;
  video_url?: string;
  limit?: number;
  items?: Record<string, string>[];
}

export interface SiteTheme { primary_color: string; logo_url: string; announcement?: string }

export interface PublicCourse { id: number; title: string; description: string; price: number; mrp: number; validity_days?: number; thumbnail_url: string }

export interface PublicSite {
  institute: { name: string; org_code: string };
  slug: string;
  theme: SiteTheme;
  sections: SiteSection[];
  courses: PublicCourse[];
  toppers: { name: string; exam: string; rank: number; score?: number; photo_url?: string }[];
  testimonials: { name: string; text: string; rating: number; photo_url?: string }[];
  teachers?: { name: string; subject: string; experience_years: number; tagline: string; photo_url: string }[];
  contact: { phone?: string; email?: string; address?: string; whatsapp?: string; instagram?: string; youtube?: string };
}

export interface AdminSite {
  slug: string;
  published: boolean;
  theme: SiteTheme;
  sections: SiteSection[];
  updated_at: string | null;
  preview: PublicSite;
}

/** Fields + labels the editor shows for each section type. */
export type ItemField = { key: string; label: string; long?: boolean; image?: boolean; icon?: boolean };
export const SECTION_META: Record<SectionType, { label: string; description: string; items?: ItemField[]; maxItems?: number }> = {
  hero: { label: "Hero banner", description: "Big headline at the top, with an optional photo" },
  stats: { label: "Stats", description: "Numbers that count up as visitors scroll", items: [{ key: "value", label: "Number (e.g. 1,000+)" }, { key: "label", label: "Label" }] },
  features: { label: "Features", description: "Why students should choose you", items: [{ key: "icon", label: "Icon", icon: true }, { key: "title", label: "Title" }, { key: "text", label: "Description", long: true }] },
  about: { label: "About", description: "Your story, with a photo" },
  courses: { label: "Courses", description: "Shows your courses automatically" },
  teachers: { label: "Teachers", description: "Shows your teachers with photos automatically" },
  steps: { label: "How it works", description: "Numbered steps to get started", items: [{ key: "title", label: "Step title" }, { key: "text", label: "Description", long: true }] },
  video: { label: "Video", description: "A YouTube video, e.g. a campus tour or demo class" },
  gallery: { label: "Photo gallery", description: "Photos of your campus, classes and events", items: [{ key: "image_url", label: "Photo", image: true }, { key: "caption", label: "Caption (optional)" }], maxItems: 24 },
  toppers: { label: "Toppers", description: "Shows your toppers (with photos) automatically" },
  testimonials: { label: "Testimonials", description: "Shows student reviews automatically" },
  faq: { label: "FAQ", description: "Questions and answers", items: [{ key: "q", label: "Question" }, { key: "a", label: "Answer", long: true }] },
  cta: { label: "Call to action", description: "A banner asking visitors to sign up" },
  contact: { label: "Contact", description: "Phone, email, map and address from Account Settings" },
};

/** Icons an institute can pick for feature cards. */
export const FEATURE_ICON_NAMES = ["award", "video", "test", "chat", "book", "star", "users", "trophy", "clock", "target", "phone", "shield"] as const;

export function newSection(type: SectionType): SiteSection {
  const base: SiteSection = { type, visible: true, title: SECTION_META[type].label };
  switch (type) {
    case "stats": return { ...base, title: "", items: [{ value: "1,000+", label: "Students" }, { value: "50+", label: "Courses" }, { value: "95%", label: "Results" }] };
    case "features": return { ...base, title: "Why choose us", items: [{ icon: "award", title: "Feature", text: "Describe it here." }] };
    case "about": return { ...base, title: "About us", text: "Tell visitors about your institute.", image_url: "" };
    case "courses": return { ...base, title: "Our courses", subtitle: "", limit: 6 };
    case "teachers": return { ...base, title: "Meet our teachers", subtitle: "Experienced faculty who care about your results." };
    case "steps": return { ...base, title: "How it works", items: [{ title: "Sign up", text: "Create your free account." }, { title: "Choose a course", text: "Pick what suits you." }, { title: "Start learning", text: "Watch, practise and improve." }] };
    case "video": return { ...base, title: "Take a look inside", subtitle: "", video_url: "" };
    case "gallery": return { ...base, title: "Life at our institute", subtitle: "", items: [] };
    case "faq": return { ...base, title: "Frequently asked questions", items: [{ q: "Question?", a: "Answer." }] };
    case "cta": return { ...base, title: "Ready to start?", text: "Create your free student account.", button_label: "Create account" };
    case "contact": return { ...base, title: "Contact us" };
    case "toppers": return { ...base, title: "Our toppers" };
    case "testimonials": return { ...base, title: "What our students say" };
    default: return base;
  }
}

/* ---------------- Public site ---------------- */

export async function fetchPublicSite(slug: string, init?: RequestInit): Promise<PublicSite | null> {
  const res = await fetch(`${API_BASE}/public/sites/${encodeURIComponent(slug)}`, init);
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, `Could not load the site (${res.status})`);
  return res.json();
}

/* ---------------- Student session ---------------- */

export interface StudentProfile {
  id: number;
  name: string;
  phone?: string;
  masked_phone?: string;
  email?: string;
  tenant_name: string;
  org_code: string;
  courses?: { id: number; title: string }[];
}

const TOKEN_KEY = "tn_student_token";
const PROFILE_KEY = "tn_student";

export function getStudent(orgCode: string): StudentProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null") as StudentProfile | null;
    // A session belongs to one institute: ignore it on another institute's site.
    return p && p.org_code === orgCode && localStorage.getItem(TOKEN_KEY) ? p : null;
  } catch {
    return null;
  }
}

export function saveStudent(token: string, profile: StudentProfile) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export function clearStudent() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(PROFILE_KEY);
}

/** Fetch a student endpoint (path relative to /api/student). 401 clears the session. */
export async function studentFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem(TOKEN_KEY) : null;
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(options.headers as Record<string, string> | undefined) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}/student${path}`, { ...options, headers });
  if (!res.ok) {
    if (res.status === 401 && token) clearStudent();
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      msg = (data as { detail?: string }).detail || msg;
    } catch { /* keep default */ }
    throw new ApiError(res.status, msg);
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export interface StudentAuthResponse { access_token: string; student: StudentProfile }

export const studentAuth = {
  login: (org_code: string, phone: string, password: string) =>
    studentFetch<StudentAuthResponse>("/auth/login", { method: "POST", body: JSON.stringify({ org_code, phone, password }) }),
  register: (org_code: string, name: string, phone: string, password: string) =>
    studentFetch<StudentAuthResponse>("/auth/register", { method: "POST", body: JSON.stringify({ org_code, name, phone, password }) }),
  requestOtp: (org_code: string, phone: string) =>
    studentFetch<{ demo?: boolean; demo_otp?: string; message: string }>("/auth/request-otp", { method: "POST", body: JSON.stringify({ org_code, phone }) }),
  verifyOtp: (org_code: string, phone: string, otp: string, name?: string) =>
    studentFetch<StudentAuthResponse>("/auth/verify", { method: "POST", body: JSON.stringify({ org_code, phone, otp, name: name || undefined }) }),
};

/** Two-letter badge from a name: "Demo Academy" -> "DA". */
export function initials(name: string) {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "") + (p[1]?.[0] ?? "")).toUpperCase() || "T";
}

export function formatPrice(n?: number | null): string {
  if (!n) return "Free";
  return `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}
