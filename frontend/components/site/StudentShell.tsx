"use client";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell, BookOpen, CalendarClock, ChevronLeft, ClipboardCheck, ClipboardList, CreditCard, Download, Globe, GraduationCap, Home,
  LayoutDashboard, LayoutGrid, Library, LifeBuoy, Loader2, LogOut, MessageCircleQuestion, Newspaper, PlayCircle, Share, TrendingUp, Users, X,
  type LucideIcon,
} from "lucide-react";
import { resolveFileUrl } from "@/lib/api";
import { useLightTheme } from "@/components/site/useLightTheme";
import { PortalContext } from "@/components/site/portal";
import { clearStudent, fetchPublicSite, getStudent, initials, studentFetch, type PublicSite, type StudentProfile } from "@/lib/site";

type Item = { label: string; path: string; icon: LucideIcon };
const NAV: { group: string; items: Item[] }[] = [
  {
    group: "Learn",
    items: [
      { label: "Dashboard", path: "", icon: LayoutDashboard },
      { label: "My courses", path: "/courses", icon: BookOpen },
      { label: "Live classes", path: "/live", icon: CalendarClock },
      { label: "Videos", path: "/videos", icon: PlayCircle },
      { label: "Library", path: "/library", icon: Library },
    ],
  },
  {
    group: "Practice",
    items: [
      { label: "Tests", path: "/tests", icon: ClipboardList },
      { label: "Assignments", path: "/assignments", icon: ClipboardCheck },
      { label: "Performance", path: "/performance", icon: TrendingUp },
      { label: "Ask a doubt", path: "/doubts", icon: MessageCircleQuestion },
    ],
  },
  {
    group: "Institute",
    items: [
      { label: "Teachers", path: "/teachers", icon: Users },
      { label: "News & jobs", path: "/news", icon: Newspaper },
      { label: "Notifications", path: "/notifications", icon: Bell },
    ],
  },
  {
    group: "Account",
    items: [
      { label: "Purchases", path: "/purchases", icon: CreditCard },
      { label: "Help & support", path: "/help", icon: LifeBuoy },
    ],
  },
];
const ALL = NAV.flatMap((g) => g.items);

/* Phone: bottom tab bar, like a native app. Everything else sits under "More". */
const TABS: Item[] = [
  { label: "Home", path: "", icon: Home },
  { label: "Courses", path: "/courses", icon: BookOpen },
  { label: "Tests", path: "/tests", icon: ClipboardList },
  { label: "Doubts", path: "/doubts", icon: MessageCircleQuestion },
];
const MORE = ALL.filter((i) => !TABS.some((t) => t.path === i.path));

/* Tints for the "More" app-icon grid (decorative; every icon has a text label). */
const TINTS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#14b8a6", "#ec4899", "#64748b", "#f97316"];

interface InstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

/** Loads the institute's site, makes sure a student of THIS institute is
 *  signed in (else redirects to its login), and renders the portal chrome:
 *  an app-style shell on phones and a sidebar layout on desktop. */
export default function StudentShell({ slug, children }: { slug: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  useLightTheme();
  const [site, setSite] = useState<PublicSite | null | undefined>(undefined);
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [sheet, setSheet] = useState(false);
  const [unread, setUnread] = useState(0);
  const [installEvt, setInstallEvt] = useState<InstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [installHidden, setInstallHidden] = useState(true);

  useEffect(() => {
    fetchPublicSite(slug).then((s) => {
      setSite(s);
      if (!s) return;
      const me = getStudent(s.institute.org_code);
      if (!me) {
        const here = window.location.pathname.replace(`/s/${slug}`, "") + window.location.search;
        router.replace(`/s/${slug}/login?next=${encodeURIComponent(here || "/learn")}`);
        return;
      }
      setStudent(me);
      // Unread = notifications newer than the last time the student opened the list.
      studentFetch<{ items: { id: number }[] }>("/notifications?per_page=50")
        .then((n) => {
          const seen = Number(localStorage.getItem(`tn_seen_notif_${s.institute.org_code}`) || 0);
          setUnread(n.items.filter((x) => x.id > seen).length);
        })
        .catch(() => {});
    }).catch(() => setSite(null));
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Install app": Android/desktop Chrome fire beforeinstallprompt; iOS needs Share → Add to Home Screen.
  useEffect(() => {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const alone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsIos(ios);
    setStandalone(alone);
    setInstallHidden(localStorage.getItem(`tn_install_dismissed_${slug}`) === "1");
    const onPrompt = (e: Event) => { e.preventDefault(); setInstallEvt(e as InstallPromptEvent); };
    const onInstalled = () => { setInstallEvt(null); setStandalone(true); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [slug]);

  useEffect(() => { setSheet(false); }, [pathname]);
  useEffect(() => {
    if (pathname.endsWith("/learn/notifications")) setUnread(0);
  }, [pathname]);
  // Lock page scroll behind the bottom sheet.
  useEffect(() => {
    document.body.style.overflow = sheet ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [sheet]);

  if (site === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-slate-50 p-6 text-center">
        <h1 className="text-xl font-semibold text-slate-900">Institute not found</h1>
        <p className="text-sm text-slate-500">Check the link you were given, or contact your institute.</p>
      </div>
    );
  }
  if (!site || !student) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f6f7fb]">
        {site && (
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl text-xl font-bold text-white shadow-lg" style={{ background: site.theme.primary_color }}>
            {initials(site.institute.name)}
          </span>
        )}
        <Loader2 className="animate-spin text-slate-400" aria-label="Loading" />
      </div>
    );
  }

  const base = `/s/${site.slug}/learn`;
  const logo = resolveFileUrl(site.theme.logo_url);
  const isActive = (path: string) => (path === "" ? pathname === base : pathname === base + path || pathname.startsWith(base + path + "/"));
  const rel = pathname.slice(base.length); // "", "/courses", "/courses/3", ...
  const isRootTab = TABS.some((t) => t.path === rel);
  const current = ALL.find((i) => isActive(i.path));
  const title =
    /^\/courses\/\d+/.test(rel) ? "Course" : /^\/tests\/\d+/.test(rel) ? "Test" : current?.label ?? "Learning";
  const focusMode = /^\/tests\/\d+/.test(rel); // full-screen while taking a test
  const moreActive = !TABS.some((t) => isActive(t.path)) || sheet;
  const canInstall = !standalone && (installEvt !== null || isIos);

  function logout() {
    clearStudent();
    router.replace(`/s/${slug}`);
  }
  function goBack() {
    if (document.querySelector("[data-test-in-progress]") && !window.confirm("Leave this test? Your answers will be lost.")) return;
    if (window.history.length > 1) router.back();
    else router.push(/^\/(courses|tests)\/\d+/.test(rel) ? `${base}${rel.split("/").slice(0, 2).join("/")}` : base);
  }
  async function install() {
    if (installEvt) {
      await installEvt.prompt();
      await installEvt.userChoice.catch(() => null);
      setInstallEvt(null);
    }
  }
  function dismissInstall() {
    localStorage.setItem(`tn_install_dismissed_${slug}`, "1");
    setInstallHidden(true);
  }

  const logoMark = (cls: string) =>
    logo ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={logo} alt="" className={`${cls} object-contain`} />
    ) : (
      <span className={`${cls} flex shrink-0 items-center justify-center font-bold text-white shadow-sm`} style={{ background: "var(--site)" }}>
        {initials(site.institute.name)}
      </span>
    );

  /* ---------------- Desktop sidebar ---------------- */
  const sidebar = (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
      <div className="flex h-16 items-center border-b border-slate-200 px-5">
        <Link href={base} className="flex min-w-0 items-center gap-2.5">
          {logoMark("h-9 w-9 rounded-xl text-sm")}
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-bold leading-tight text-slate-900">{site.institute.name}</span>
            <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">Student portal</span>
          </span>
        </Link>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Student portal">
        {NAV.map((g) => (
          <div key={g.group}>
            <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g.group}</p>
            <ul className="space-y-0.5">
              {g.items.map((it) => {
                const active = isActive(it.path);
                const Icon = it.icon;
                return (
                  <li key={it.label}>
                    <Link
                      href={base + it.path}
                      aria-current={active ? "page" : undefined}
                      className={`group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${active ? "text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
                      style={active ? { background: "var(--site)" } : undefined}
                    >
                      <Icon size={17} className={active ? "" : "text-slate-400 group-hover:text-slate-600"} aria-hidden />
                      <span className="flex-1">{it.label}</span>
                      {it.path === "/notifications" && unread > 0 && (
                        <span className={`rounded-full px-1.5 text-[11px] font-bold ${active ? "bg-white/25" : "bg-red-500 text-white"}`}>{unread}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-slate-200 p-3">
        <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: "var(--site)" }} aria-hidden>{initials(student.name)}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-slate-900">{student.name}</span>
            <span className="block truncate text-xs text-slate-500">{student.masked_phone || student.phone || "Student"}</span>
          </span>
          <button type="button" onClick={logout} className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-slate-900" aria-label="Log out" title="Log out"><LogOut size={16} /></button>
        </div>
      </div>
    </aside>
  );

  /* ---------------- Phone: app bar ---------------- */
  const appBar = (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden">
      <div className="flex h-14 items-center gap-2 px-2">
        {isRootTab ? (
          <Link href={base} className="tap flex min-w-0 flex-1 items-center gap-2.5 pl-2">
            {logoMark("h-8 w-8 rounded-[10px] text-xs")}
            <span className="truncate text-[17px] font-bold text-slate-900">{rel === "" ? site.institute.name : title}</span>
          </Link>
        ) : (
          <>
            <button type="button" onClick={goBack} className="tap flex h-10 w-10 items-center justify-center rounded-full text-slate-700 active:bg-slate-100" aria-label="Back">
              <ChevronLeft size={24} />
            </button>
            <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold text-slate-900">{title}</h1>
          </>
        )}
        <Link href={`${base}/notifications`} className="tap relative flex h-10 w-10 items-center justify-center rounded-full text-slate-700 active:bg-slate-100" aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}>
          <Bell size={21} />
          {unread > 0 && <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">{unread}</span>}
        </Link>
        <button type="button" onClick={() => setSheet(true)} className="tap flex h-10 w-10 items-center justify-center rounded-full" aria-label="Profile and menu">
          <span className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: "var(--site)" }}>{initials(student.name)}</span>
        </button>
      </div>
    </header>
  );

  /* ---------------- Phone: bottom tab bar ---------------- */
  const tabBar = (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="Main">
      <ul className="mx-auto grid h-16 max-w-md grid-cols-5">
        {[...TABS, { label: "More", path: "#more", icon: LayoutGrid }].map((t) => {
          const more = t.path === "#more";
          const active = more ? moreActive : isActive(t.path) && !sheet;
          const Icon = t.icon;
          const inner = (
            <>
              <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${active ? "bg-[color-mix(in_srgb,var(--site)_14%,white)]" : ""}`}>
                <Icon size={21} strokeWidth={active ? 2.4 : 1.9} style={active ? { color: "var(--site)" } : undefined} className={active ? "" : "text-slate-500"} aria-hidden />
              </span>
              <span className={`text-[11px] ${active ? "font-bold" : "font-medium text-slate-500"}`} style={active ? { color: "var(--site)" } : undefined}>{t.label}</span>
            </>
          );
          return (
            <li key={t.label}>
              {more ? (
                <button type="button" onClick={() => setSheet(true)} className="tap flex h-full w-full flex-col items-center justify-center gap-0.5" aria-expanded={sheet} aria-haspopup="dialog">{inner}</button>
              ) : (
                <Link href={base + t.path} className="tap flex h-full w-full flex-col items-center justify-center gap-0.5" aria-current={active ? "page" : undefined}>{inner}</Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );

  /* ---------------- Phone: "More" bottom sheet ---------------- */
  const moreSheet = sheet && (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="More">
      <button type="button" className="app-fade absolute inset-0 bg-slate-900/45" onClick={() => setSheet(false)} aria-label="Close" />
      <div className="app-sheet absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-[28px] bg-[#f6f7fb] pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl">
        <div className="sticky top-0 z-10 bg-[#f6f7fb] pb-2 pt-2.5">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-300" aria-hidden />
          <button type="button" onClick={() => setSheet(false)} className="absolute right-3 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="space-y-4 px-4">
          {/* Profile card */}
          <div className="flex items-center gap-3 rounded-2xl p-4 text-white shadow-sm" style={{ background: "linear-gradient(130deg, color-mix(in srgb, var(--site) 85%, black), var(--site))" }}>
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-lg font-bold ring-2 ring-white/30">{initials(student.name)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-base font-bold">{student.name}</span>
              <span className="block truncate text-sm text-white/75">{student.masked_phone || student.phone} · {site.institute.name}</span>
            </span>
          </div>

          {canInstall && (
            <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: "var(--site)" }}><Download size={20} aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-slate-900">Install the app</span>
                <span className="block text-xs text-slate-500">{installEvt ? "Open it from your home screen, full screen." : <>Tap <Share size={12} className="inline -mt-0.5" aria-label="Share" /> then “Add to Home Screen”.</>}</span>
              </span>
              {installEvt && <button type="button" onClick={install} className="tap h-9 rounded-full px-4 text-sm font-semibold text-white" style={{ background: "var(--site)" }}>Install</button>}
            </div>
          )}

          <ul className="grid grid-cols-4 gap-x-2 gap-y-4 rounded-2xl bg-white p-4 shadow-sm">
            {MORE.map((it, i) => {
              const Icon = it.icon;
              return (
                <li key={it.label}>
                  <Link href={base + it.path} className="tap flex flex-col items-center gap-1.5 text-center">
                    <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-sm" style={{ background: TINTS[i % TINTS.length] }}>
                      <Icon size={22} aria-hidden />
                      {it.path === "/notifications" && unread > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold ring-2 ring-white">{unread}</span>}
                    </span>
                    <span className="text-[11.5px] font-medium leading-tight text-slate-700">{it.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>

          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white shadow-sm">
            <li>
              <Link href={`/s/${site.slug}`} className="flex items-center gap-3 px-4 py-3.5 text-[15px] font-medium text-slate-800 active:bg-slate-50">
                <Globe size={19} className="text-slate-500" aria-hidden /> Institute website
              </Link>
            </li>
            <li>
              <button type="button" onClick={logout} className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[15px] font-medium text-red-600 active:bg-red-50">
                <LogOut size={19} aria-hidden /> Log out
              </button>
            </li>
          </ul>
          <p className="pb-2 text-center text-xs text-slate-400">Powered by TeachNest</p>
        </div>
      </div>
    </div>
  );

  return (
    <PortalContext.Provider value={{ site, student, base }}>
      <div style={{ "--site": site.theme.primary_color } as CSSProperties} className="student-app min-h-screen bg-[#f6f7fb] text-slate-900 antialiased">
        {sidebar}
        <div className="lg:pl-64">
          {appBar}
          {/* Desktop top bar */}
          <header className="sticky top-0 z-20 hidden border-b border-slate-200/80 bg-white/85 backdrop-blur lg:block">
            <div className="flex h-16 items-center gap-3 px-8">
              <p className="text-sm font-medium text-slate-500"><GraduationCap size={16} className="-mt-0.5 mr-1.5 inline" aria-hidden />{title}</p>
              <div className="ml-auto flex items-center gap-1">
                <Link href={`/s/${site.slug}`} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"><Globe size={16} aria-hidden /> Website</Link>
                <Link href={`${base}/notifications`} className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}>
                  <Bell size={19} />
                  {unread > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" aria-hidden />}
                </Link>
              </div>
            </div>
          </header>

          <main className={`mx-auto max-w-6xl px-4 pt-4 sm:px-6 lg:px-8 lg:py-8 ${focusMode ? "pb-8" : "pb-[calc(5.5rem+env(safe-area-inset-bottom))]"}`}>
            {canInstall && !installHidden && rel === "" && (
              <div className="app-fade mb-4 flex items-center gap-3 rounded-2xl bg-white p-3 pr-2 shadow-sm ring-1 ring-slate-200/70 lg:hidden">
                {logoMark("h-10 w-10 rounded-xl text-sm")}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">Get the app</span>
                  <span className="block text-xs text-slate-500">{installEvt ? `${site.institute.name} on your home screen.` : <>Tap <Share size={11} className="inline -mt-0.5" aria-label="Share" /> then “Add to Home Screen”.</>}</span>
                </span>
                {installEvt && <button type="button" onClick={install} className="tap h-8 rounded-full px-3.5 text-xs font-bold text-white" style={{ background: "var(--site)" }}>Install</button>}
                <button type="button" onClick={dismissInstall} className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 active:bg-slate-100" aria-label="Dismiss"><X size={16} /></button>
              </div>
            )}
            <div key={pathname} className="app-page">{children}</div>
          </main>
        </div>
        {!focusMode && tabBar}
        {moreSheet}
      </div>
    </PortalContext.Provider>
  );
}
