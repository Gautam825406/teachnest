"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  Briefcase,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  FileCheck,
  FileText,
  GraduationCap,
  HelpCircle,
  Image,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  Moon,
  Newspaper,
  Package,
  PlaySquare,
  Plug,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Sun,
  TicketPercent,
  UserPlus,
  Users,
  Video,
  X,
  ScrollText,
  Globe,
  type LucideIcon,
} from "lucide-react";
import { ALL_NAV_ITEMS, NAV, type NavItem } from "@/lib/nav";

const NAV_OPEN_KEY = "cw_nav_open";
import { apiFetch, clearAuth, getStoredUser, type AuthUser } from "@/lib/api";
import { canOpen } from "@/lib/permissions";

/** One muted icon per nav label. Children reuse the same map in the palette. */
const NAV_ICONS: Record<string, LucideIcon> = {
  Dashboard: LayoutDashboard,
  Courses: BookOpen,
  "All Courses": BookOpen,
  "Add Course": BookOpen,
  "Course Category": BookOpen,
  "Course Sub Category": BookOpen,
  "Add Subject": BookOpen,
  "Add Topic": BookOpen,
  "Add Videos": Video,
  Packages: Package,
  "Copy Course": BookOpen,
  Teachers: Users,
  Seminars: CalendarDays,
  "Item Bundles": Package,
  "YouTube Playlist": PlaySquare,
  "Test Series": ClipboardList,
  "Student Doubts": HelpCircle,
  "AI Question Paper Generator": Sparkles,
  "Video Assignments": Video,
  "Test Assignments": FileCheck,
  "Notes & Docs": FileText,
  "Previous Papers": Archive,
  "Score Sheet": BarChart3,
  "E-Books": BookMarked,
  Students: GraduationCap,
  Website: Globe,
  Leads: UserPlus,
  "Toppers & Reviews": Star,
  "App Banners": Image,
  "Push Notifications": Bell,
  "Current Affairs": Newspaper,
  "Latest Jobs": Briefcase,
  "Purchases & Orders": ShoppingCart,
  "Discounts & Coupons": TicketPercent,
  "OTP Usage": KeyRound,
  "Help & Support": LifeBuoy,
  Integrations: Plug,
  "User Management": ShieldCheck,
  Users: Users,
  Roles: ShieldCheck,
  "System Logs": ScrollText,
  "Account Settings": Settings,
};

/** Colours for the app-style menu tiles on phones (cycled by position). */
const TINTS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#14b8a6", "#ec4899", "#64748b", "#f97316"];

/** Bottom-tab candidates on phones, in priority order; the first four the
 *  signed-in role may open become tabs, then "Menu". */
const TAB_CANDIDATES: { label: string; short: string; href: string }[] = [
  { label: "Dashboard", short: "Home", href: "/dashboard" },
  { label: "Courses", short: "Courses", href: "/dashboard/courses" },
  { label: "Students", short: "Students", href: "/dashboard/students" },
  { label: "Purchases & Orders", short: "Orders", href: "/dashboard/orders" },
  { label: "Student Doubts", short: "Doubts", href: "/dashboard/doubts" },
  { label: "Test Series", short: "Tests", href: "/dashboard/test-series" },
  { label: "Website", short: "Website", href: "/dashboard/website" },
];

/** Title for the phone app bar: the nav label of this page, or of its closest parent. */
function titleFor(pathname: string): string {
  const exact = ALL_NAV_ITEMS.find((i) => i.href === pathname);
  if (exact) return exact.label;
  let best: NavItem | undefined;
  for (const i of ALL_NAV_ITEMS) {
    const h = i.href.split("?")[0];
    if (h !== "/dashboard" && pathname.startsWith(h + "/") && (!best || h.length > best.href.split("?")[0].length)) best = i;
  }
  if (best) return best.label;
  if (pathname.endsWith("/new")) return "Add new";
  return "TeachNest";
}

function applyTheme(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  localStorage.setItem("cw_theme", dark ? "dark" : "light");
}

function initialsFor(user: AuthUser | null): string {
  const name = user?.tenant_name || user?.username || "";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TN";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [dark, setDark] = useState(false);
  const [drawer, setDrawer] = useState(false);
  // Phone "Menu" bottom sheet (replaces the drawer on small screens).
  const [sheet, setSheet] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  // Expanded/collapsed state of nav items that have sub-links, keyed by label.
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let saved: Record<string, boolean> = {};
    try {
      const parsed = JSON.parse(localStorage.getItem(NAV_OPEN_KEY) || "{}");
      if (parsed && typeof parsed === "object") saved = parsed;
    } catch { /* ignore a corrupt value */ }
    // A group holding the page being loaded starts open, whatever was saved.
    for (const g of NAV) for (const item of g.items) {
      if (item.children?.some((c) => window.location.pathname === c.href.split("?")[0])) saved[item.label] = true;
    }
    setOpenGroups(saved);
  }, []);

  useEffect(() => {
    setUser(getStoredUser());
    // Refresh role + permissions from the server: a stored user may predate a
    // role change (or this field), and the Admin can edit roles at any time.
    apiFetch<AuthUser>("/auth/me")
      .then((fresh) => {
        if (!fresh) return;
        localStorage.setItem("cw_user", JSON.stringify(fresh));
        setUser(fresh);
      })
      .catch(() => { /* 401 already redirects to login; otherwise keep the stored user */ });
    const saved = localStorage.getItem("cw_theme");
    const isDark = saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  const openPalette = useCallback(() => { setPaletteOpen(true); setQuery(""); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if (e.key === "Escape") setPaletteOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { if (paletteOpen) inputRef.current?.focus(); }, [paletteOpen]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const allowedItems = ALL_NAV_ITEMS.filter((i) => !Array.isArray(user?.permissions) || canOpen(user, i.href));
    if (!q) return allowedItems;
    return allowedItems.filter((i) => i.label.toLowerCase().includes(q));
  }, [query, user]);

  const logout = () => { clearAuth(); router.push("/login"); };
  const isActive = (href: string) => pathname === href.split("?")[0];
  // Until the user's permissions are known (first paint, or an old stored
  // session) nothing is hidden; the backend enforces access either way.
  const permsKnown = Array.isArray(user?.permissions);
  const visible = (href: string) => !permsKnown || canOpen(user, href);
  const nav = useMemo(
    () =>
      NAV.map((g) => ({
        ...g,
        items: g.items
          .map((item) => (item.children ? { ...item, children: item.children.filter((c) => visible(c.href)) } : item))
          .filter((item) => (item.children ? item.children.length > 0 : visible(item.href))),
      })).filter((g) => g.items.length > 0),
    [user], // eslint-disable-line react-hooks/exhaustive-deps -- visible() depends only on user
  );
  const pageAllowed = visible(pathname);
  const tabs = useMemo(
    () => TAB_CANDIDATES.filter((t) => visible(t.href)).slice(0, 4),
    [user], // eslint-disable-line react-hooks/exhaustive-deps -- visible() depends only on user
  );
  // Tab pages show the institute in the app bar; deeper pages show back + title.
  const onTab = tabs.some((t) => t.href === pathname) || pathname === "/dashboard";
  const tabActive = (href: string) => (href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(href + "/"));
  const pageTitle = titleFor(pathname);
  const goBack = () => {
    if (window.history.length > 1) router.back();
    else router.push("/dashboard");
  };
  // Close the menu sheet whenever the page changes.
  useEffect(() => { setSheet(false); }, [pathname]);
  // Lock page scroll behind the sheet.
  useEffect(() => {
    if (!sheet) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSheet(false); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [sheet]);
  const hasActiveChild = (item: NavItem) => !!item.children?.some((c) => isActive(c.href));
  // A group is open if the user opened it, or — when they haven't chosen — if it holds the current page.
  const isOpen = (item: NavItem) => openGroups[item.label] ?? hasActiveChild(item);

  const setGroupOpen = useCallback((label: string, open: boolean) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [label]: open };
      try { localStorage.setItem(NAV_OPEN_KEY, JSON.stringify(next)); } catch { /* storage full or blocked */ }
      return next;
    });
  }, []);

  // Navigating into a group (e.g. via Quick find) always reveals it, so the current page is never hidden.
  useEffect(() => {
    for (const g of NAV) for (const item of g.items) {
      if (item.children?.some((c) => pathname === c.href.split("?")[0]) && openGroups[item.label] === false) {
        setGroupOpen(item.label, true);
      }
    }
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps -- run on navigation only

  const navLinkClass = (active: boolean) =>
    `relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] transition-all duration-200 ${
      active
        ? "bg-brand-50 font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-200"
        : "text-stone-700 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
    }`;

  const sidebar = (
    <div className="flex h-full flex-col overflow-y-auto bg-white dark:bg-stone-900">
      {/* Wordmark */}
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <Link href="/dashboard" className="flex items-center gap-2.5" onClick={() => setDrawer(false)}>
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700">
            <GraduationCap size={18} className="text-white" />
          </span>
          <span className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight text-brand-700 dark:text-stone-100">TeachNest</span>
            <span className="block text-[11px] text-stone-500 dark:text-stone-400">Admin</span>
          </span>
        </Link>
        <button className="rounded-lg p-2 text-stone-500 transition-colors duration-200 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800 lg:hidden" onClick={() => setDrawer(false)} aria-label="Close menu"><X size={18} /></button>
      </div>

      <nav className="flex-1 px-3 pb-4">
        {nav.map((g) => (
          <div key={g.group} className="mt-4 first:mt-2">
            <p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-stone-400 dark:text-stone-500">{g.group}</p>
            {g.items.map((item) => {
              const Icon = NAV_ICONS[item.label] ?? LayoutDashboard;
              const active = isActive(item.href);
              if (item.children) {
                const open = isOpen(item);
                const inGroup = hasActiveChild(item);
                const panelId = `nav-group-${item.label.replace(/\W+/g, "-").toLowerCase()}`;
                return (
                  <div key={item.href + item.label}>
                    <button
                      type="button"
                      onClick={() => setGroupOpen(item.label, !open)}
                      aria-expanded={open}
                      aria-controls={panelId}
                      className={`relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13.5px] transition-all duration-200 hover:bg-stone-100 dark:hover:bg-stone-800 ${
                        inGroup ? "font-medium text-brand-700 dark:text-brand-200" : "text-stone-700 dark:text-stone-300"
                      }`}
                    >
                      <Icon size={16} className={inGroup ? "shrink-0 text-brand-700 dark:text-brand-200" : "shrink-0 text-stone-500 dark:text-stone-400"} />
                      <span className="truncate">{item.label}</span>
                      <ChevronDown
                        size={15}
                        aria-hidden
                        className={`ml-auto shrink-0 text-stone-400 transition-transform duration-200 dark:text-stone-500 ${open ? "rotate-0" : "-rotate-90"}`}
                      />
                    </button>
                    {/* grid-rows 0fr→1fr animates height; visibility keeps hidden links out of the Tab order. */}
                    <div
                      id={panelId}
                      className={`grid transition-[grid-template-rows,visibility] duration-200 ease-out ${open ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]"}`}
                    >
                      <div className="overflow-hidden">
                    <div className="mb-1 ml-[22px] border-l border-stone-200 pl-3 dark:border-stone-800">
                      {item.children.map((child) => {
                        const childActive = isActive(child.href);
                        return (
                          <Link
                            key={child.href + child.label}
                            href={child.href}
                            onClick={() => setDrawer(false)}
                            className={`relative block rounded-lg px-3 py-1.5 text-[13px] transition-all duration-200 ${
                              childActive
                                ? "bg-brand-50 font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-200"
                                : "text-stone-600 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
                            }`}
                            aria-current={childActive ? "page" : undefined}
                          >
                            <span aria-hidden className={`absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-brand-600 transition-all duration-200 ${childActive ? "scale-y-100 opacity-100" : "scale-y-50 opacity-0"}`} />
                            {child.label}
                          </Link>
                        );
                      })}
                    </div>
                      </div>
                    </div>
                  </div>
                );
              }
              return (
                <Link
                  key={item.href + item.label}
                  href={item.href}
                  onClick={() => setDrawer(false)}
                  className={navLinkClass(active)}
                  aria-current={active ? "page" : undefined}
                >
                  <span aria-hidden className={`absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-brand-600 transition-all duration-200 ${active ? "scale-y-100 opacity-100" : "scale-y-50 opacity-0"}`} />
                  <Icon size={16} className={active ? "shrink-0 text-brand-700 dark:text-brand-200" : "shrink-0 text-stone-500 dark:text-stone-400"} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Sidebar footer */}
      <div className="border-t border-stone-200 px-4 py-3 dark:border-stone-800">
        <p className="text-[11px] leading-relaxed text-stone-400 dark:text-stone-500">
          TeachNest <span className="mx-1">•</span> v3.0.0
        </p>
        <p className="text-[11px] leading-relaxed text-stone-400 dark:text-stone-500">Admin Panel</p>
        <button
          onClick={logout}
          className="mt-2 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] text-stone-600 transition-colors duration-200 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
        >
          <LogOut size={16} className="shrink-0 text-stone-500 dark:text-stone-400" />
          Log out
        </button>
      </div>
    </div>
  );

  return (
    <div className="admin-app flex min-h-screen bg-stone-50 dark:bg-stone-950">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-stone-200 dark:border-stone-800 lg:block">{sidebar}</aside>
      {/* Tablet drawer (the phone layout uses the Menu sheet instead) */}
      {drawer && (
        <div className="motion-fade-in fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 shadow-xl">{sidebar}</aside>
        </div>
      )}

      {/* min-w-0 lets this column shrink to the screen, so wide content scrolls inside its card instead of being cut off */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col lg:pl-64">
        {/* Phone app bar */}
        <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl dark:border-stone-800 dark:bg-stone-900/90 lg:hidden">
          <div className="flex h-14 items-center gap-1 px-2">
            {onTab ? (
              <Link href="/dashboard" className="tap ml-1 flex min-w-0 items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-800 text-[12px] font-bold text-white shadow-sm">
                  {initialsFor(user)}
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-[15px] font-semibold tracking-tight text-stone-900 dark:text-stone-50">{user?.tenant_name || "TeachNest"}</span>
                  <span className="block text-[11px] text-stone-500 dark:text-stone-400">{(user?.role || "Admin")} <span className="text-emerald-600 dark:text-emerald-400">• Active</span></span>
                </span>
              </Link>
            ) : (
              <>
                <button type="button" onClick={goBack} className="tap flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-stone-700 active:bg-stone-100 dark:text-stone-200 dark:active:bg-stone-800" aria-label="Back">
                  <ArrowLeft size={21} />
                </button>
                <h1 className="min-w-0 truncate text-[16px] font-semibold tracking-tight text-stone-900 dark:text-stone-50">{pageTitle}</h1>
              </>
            )}
            <div className="ml-auto flex items-center">
              <button type="button" onClick={openPalette} className="tap flex h-10 w-10 items-center justify-center rounded-full text-stone-600 active:bg-stone-100 dark:text-stone-300 dark:active:bg-stone-800" aria-label="Quick find"><Search size={19} /></button>
              <button type="button" onClick={() => setSheet(true)} className="tap ml-0.5 flex h-10 w-10 items-center justify-center rounded-full" aria-label="Open menu">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-700 text-[11px] font-semibold text-white ring-2 ring-brand-100 dark:ring-brand-900">{initialsFor(user)}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Desktop top bar */}
        <header className="sticky top-0 z-30 hidden h-14 items-center gap-3 border-b border-stone-200 bg-white px-4 dark:border-stone-800 dark:bg-stone-900 sm:px-6 lg:flex">
          <button
            onClick={openPalette}
            className="hidden h-9 flex-1 items-center gap-2 rounded-lg border border-stone-300 px-3 text-[13px] text-stone-400 hover:border-stone-400 dark:border-stone-700 dark:hover:border-stone-600 sm:flex sm:max-w-md"
          >
            <Search size={16} className="shrink-0 text-stone-400" />
            <span className="truncate">Quick find...</span>
            <kbd className="ml-auto shrink-0 rounded border border-stone-300 px-1.5 py-0.5 text-[11px] text-stone-500 dark:border-stone-600 dark:text-stone-400">Ctrl+K</kbd>
          </button>
          <button onClick={openPalette} className="rounded-lg p-2 text-stone-600 transition-colors duration-200 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800 sm:hidden" aria-label="Quick find"><Search size={18} /></button>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => { const next = !dark; setDark(next); applyTheme(next); }}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-300 text-stone-600 transition-colors duration-200 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
              title="Toggle theme"
              aria-label="Toggle theme"
            >
              <span key={dark ? "sun" : "moon"} className="motion-icon-spin flex items-center justify-center">
                {dark ? <Sun size={16} /> : <Moon size={16} />}
              </span>
            </button>
            {user && (
              <div className="hidden items-center gap-2.5 md:flex">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-700 text-[12px] font-semibold text-white">
                  {initialsFor(user)}
                </span>
                <div className="leading-tight">
                  <p className="text-[13px] font-semibold text-stone-900 dark:text-stone-100">{user.tenant_name || user.username}</p>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    {(user.role || "USER").toUpperCase()}{" "}
                    <span className="text-emerald-600 dark:text-emerald-400">• Active</span>
                  </p>
                </div>
              </div>
            )}
            <button onClick={logout} className="rounded-lg p-2 text-stone-600 transition-colors duration-200 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800" title="Logout" aria-label="Logout"><LogOut size={18} /></button>
          </div>
        </header>

        <main className="flex-1 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 lg:py-6">
          <div className="mx-auto w-full min-w-0 max-w-[1200px]">
            {pageAllowed ? (
              children
            ) : (
              <div className="mx-auto mt-10 max-w-md rounded-xl border border-stone-200 bg-white p-8 text-center shadow-sm dark:border-stone-800 dark:bg-stone-900" role="alert">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
                  <ShieldCheck size={20} aria-hidden />
                </span>
                <h1 className="mt-4 text-lg font-semibold text-stone-900 dark:text-stone-100">You don&apos;t have access to this page</h1>
                <p className="mt-1.5 text-[13px] text-stone-500 dark:text-stone-400">
                  Your role ({user?.role || "unknown"}) doesn&apos;t include the permission this page needs. Ask your institute Admin to update your role on the Roles page.
                </p>
                <Link href="/dashboard" className="mt-5 inline-flex h-9 items-center rounded-lg bg-brand-700 px-4 text-sm font-medium text-white hover:bg-brand-800">Back to dashboard</Link>
              </div>
            )}
          </div>
        </main>

        <footer className="hidden border-t border-stone-200 px-4 py-4 text-center lg:block text-[12px] text-stone-400 dark:border-stone-800 dark:text-stone-500">
          © All Rights Reserved. <span className="mx-1">|</span> <Link href="/dashboard/settings" className="hover:text-stone-600 hover:underline dark:hover:text-stone-300">Privacy Policy</Link> <span className="mx-1">•</span> <Link href="/dashboard/settings" className="hover:text-stone-600 hover:underline dark:hover:text-stone-300">Terms and Conditions</Link>
        </footer>
      </div>

      {/* Phone bottom tabs */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl dark:border-stone-800 dark:bg-stone-900/95 lg:hidden" aria-label="Main">
        <div className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
          {tabs.map((t) => {
            const Icon = NAV_ICONS[t.label] ?? LayoutDashboard;
            const active = tabActive(t.href) && !sheet;
            return (
              <Link key={t.href} href={t.href} className="tap flex h-16 flex-col items-center justify-center gap-1" aria-current={active ? "page" : undefined}>
                <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200 ${active ? "bg-brand-100 text-brand-800 dark:bg-brand-900/70 dark:text-brand-100" : "text-stone-500 dark:text-stone-400"}`}>
                  <Icon size={20} strokeWidth={active ? 2.3 : 1.9} aria-hidden />
                </span>
                <span className={`text-[11px] ${active ? "font-semibold text-brand-800 dark:text-brand-100" : "text-stone-500 dark:text-stone-400"}`}>{t.short}</span>
              </Link>
            );
          })}
          <button type="button" onClick={() => setSheet(true)} className="tap flex h-16 flex-col items-center justify-center gap-1" aria-haspopup="dialog" aria-expanded={sheet}>
            <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200 ${sheet || (!tabs.some((t) => tabActive(t.href))) ? "bg-brand-100 text-brand-800 dark:bg-brand-900/70 dark:text-brand-100" : "text-stone-500 dark:text-stone-400"}`}>
              <LayoutGrid size={20} aria-hidden />
            </span>
            <span className={`text-[11px] ${sheet || !tabs.some((t) => tabActive(t.href)) ? "font-semibold text-brand-800 dark:text-brand-100" : "text-stone-500 dark:text-stone-400"}`}>Menu</span>
          </button>
        </div>
      </nav>

      {/* Phone Menu sheet: every page as an app tile */}
      {sheet && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" className="app-fade absolute inset-0 bg-black/50" onClick={() => setSheet(false)} aria-label="Close menu" />
          <div className="app-sheet absolute inset-x-0 bottom-0 flex max-h-[88vh] flex-col rounded-t-3xl bg-stone-50 shadow-2xl dark:bg-stone-950">
            <div className="flex justify-center pb-1 pt-2.5" aria-hidden><span className="h-1.5 w-10 rounded-full bg-stone-300 dark:bg-stone-700" /></div>
            <div className="overflow-y-auto overscroll-contain px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
              {/* Profile card */}
              <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 p-4 text-white shadow-md">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-base font-bold">{initialsFor(user)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{user?.tenant_name || user?.username || "TeachNest"}</span>
                  <span className="block truncate text-[12px] text-white/75">{user?.username} · {user?.role || "Admin"}</span>
                </span>
                <button
                  type="button"
                  onClick={() => { const next = !dark; setDark(next); applyTheme(next); }}
                  className="tap flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15"
                  aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
                >
                  {dark ? <Sun size={18} /> : <Moon size={18} />}
                </button>
              </div>

              <button type="button" onClick={() => { setSheet(false); openPalette(); }} className="tap mt-3 flex h-11 w-full items-center gap-2.5 rounded-xl border border-stone-200 bg-white px-3.5 text-[14px] text-stone-400 dark:border-stone-800 dark:bg-stone-900">
                <Search size={17} aria-hidden /> Search pages...
              </button>

              {nav.map((g, gi) => {
                const tiles = g.items.flatMap((it) => (it.children ? it.children.filter((c) => !c.href.includes("?")) : [it]));
                return (
                  <section key={g.group} className="mt-5">
                    <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">{g.group}</h2>
                    <div className="grid grid-cols-4 gap-x-2 gap-y-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-200/70 dark:bg-stone-900 dark:ring-stone-800">
                      {tiles.map((it, i) => {
                        const Icon = NAV_ICONS[it.label] ?? LayoutDashboard;
                        const active = isActive(it.href);
                        return (
                          <Link key={it.href + it.label} href={it.href} className="tap flex flex-col items-center gap-1.5 text-center" aria-current={active ? "page" : undefined}>
                            <span className={`flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-sm ${active ? "ring-2 ring-offset-2 ring-brand-500 dark:ring-offset-stone-900" : ""}`} style={{ background: TINTS[(gi * 3 + i) % TINTS.length] }}>
                              <Icon size={21} aria-hidden />
                            </span>
                            <span className="line-clamp-2 text-[11px] leading-tight text-stone-700 dark:text-stone-300">{it.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </section>
                );
              })}

              <button type="button" onClick={logout} className="tap mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white text-[15px] font-medium text-red-600 shadow-sm ring-1 ring-stone-200/70 dark:bg-stone-900 dark:text-red-400 dark:ring-stone-800">
                <LogOut size={18} aria-hidden /> Log out
              </button>
              <p className="mt-3 text-center text-[11px] text-stone-400">TeachNest Admin</p>
            </div>
          </div>
        </div>
      )}

      {/* Command palette */}
      {paletteOpen && (
        <div className="motion-fade-in fixed inset-0 z-50 bg-black/60 p-4" onClick={() => setPaletteOpen(false)}>
          <div className="motion-pop-in mx-auto mt-20 max-w-lg overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xl dark:border-stone-800 dark:bg-stone-900" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-stone-200 px-4 py-3 dark:border-stone-800">
              <Search size={18} className="shrink-0 text-stone-400" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Quick find... type a page name"
                className="flex-1 bg-transparent text-sm text-stone-900 outline-none placeholder:text-stone-400 dark:text-stone-100"
                onKeyDown={(e) => { if (e.key === "Enter" && results[0]) { setPaletteOpen(false); router.push(results[0].href); } }}
              />
              <kbd className="rounded border border-stone-300 px-1.5 py-0.5 text-[11px] text-stone-500 dark:border-stone-600 dark:text-stone-400">Esc</kbd>
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              {results.length === 0 && <p className="p-3 text-[13px] text-stone-500 dark:text-stone-400">No matching pages.</p>}
              {results.map((item) => {
                const Icon = NAV_ICONS[item.label] ?? LayoutDashboard;
                return (
                  <button
                    key={item.href + item.label}
                    onClick={() => { setPaletteOpen(false); router.push(item.href); }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] text-stone-700 transition-colors duration-200 hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800"
                  >
                    <Icon size={16} className="shrink-0 text-stone-500 dark:text-stone-400" />
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div className="border-t border-stone-200 px-4 py-2.5 text-[11px] text-stone-400 dark:border-stone-800 dark:text-stone-500">
              Type to filter &nbsp;•&nbsp; Enter to open the first result &nbsp;•&nbsp; Esc to close
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
