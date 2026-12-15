"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight, Award, BookOpen, Briefcase, CalendarClock, ChevronLeft, ChevronRight, ClipboardCheck, ClipboardList, Flame, Library,
  MessageCircleQuestion, Newspaper, PlayCircle, Sparkles, Target, TrendingUp, Trophy, Users, Video,
} from "lucide-react";
import { resolveFileUrl } from "@/lib/api";
import { initials } from "@/lib/site";
import {
  BrandLink, CourseThumb, Empty, Panel, SeeAll, Skeleton, StatusPill, daysUntil, fmtDate, pct, toDate, usePortal, useStudentData,
  type Course, type Paged,
} from "@/components/site/portal";

interface Home {
  banners: { id: number; name: string; image_url: string; status: string }[];
  test_series: { id: number; title: string; description: string; category: string }[];
  current_affairs: { id: number; title: string; content: string; published_date: string | null; created_at: string }[];
  jobs: { id: number; title: string; description: string; thumbnail_url: string; created_at: string }[];
  toppers: { id: number; student_name: string; exam: string; rank: number; score: number }[];
}
interface Score { id: number; chapter_test: string; score: number; total_marks: number; created_at: string; test_series_id: number | null }
interface Seminar { id: number; title: string; category: string; scheduled_at: string | null; meeting_url: string }
interface Assignments {
  video_assignments: { id: number; title: string; due_date: string | null; my_submission: unknown | null }[];
  test_assignments: { id: number; title: string; due_date: string | null; test_series_id: number | null; my_result: unknown | null }[];
}
interface Doubt { id: number; status: string; teacher_reply: string; ai_answer: string }
interface Notice { id: number; title: string; body: string; created_at: string }

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/* Recent test results as columns (% of marks). Single series → no legend;
 * exact values on hover/focus, the latest one labelled directly. */
function ScoreTrend({ scores }: { scores: Score[] }) {
  const recent = [...scores].reverse().slice(-8);
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div>
      <div className="relative h-44 pl-8">
        {[100, 50, 0].map((v) => (
          <div key={v} className="absolute left-8 right-0 border-t border-dashed border-slate-200" style={{ bottom: `${v}%` }}>
            <span className="absolute -left-8 -translate-y-1/2 text-[11px] tabular-nums text-slate-400">{v}%</span>
          </div>
        ))}
        <div className="relative flex h-full items-end justify-around gap-2">
          {recent.map((s, i) => {
            const p = pct(s.score, s.total_marks);
            const last = i === recent.length - 1;
            return (
              <button
                key={s.id}
                type="button"
                className="group relative flex h-full w-full max-w-[28px] items-end justify-center focus:outline-none"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${s.chapter_test}: ${s.score} of ${s.total_marks} marks, ${p}%, ${fmtDate(s.created_at)}`}
              >
                <span
                  className="viz-bar block w-full max-w-[24px] rounded-t-[4px] transition-[filter] group-hover:brightness-110 group-focus-visible:ring-2 group-focus-visible:ring-slate-900"
                  style={{ height: `${Math.max(p, 2)}%`, background: "var(--site)", opacity: last ? 1 : 0.72 }}
                />
                {last && hover === null && (
                  <span className="absolute left-1/2 -translate-x-1/2 text-xs font-bold tabular-nums text-slate-800" style={{ bottom: `calc(${Math.max(p, 2)}% + 4px)` }}>{p}%</span>
                )}
                {hover === i && (
                  <span className="pointer-events-none absolute z-10 w-44 -translate-x-1/2 rounded-lg bg-slate-900 px-3 py-2 text-left text-xs text-white shadow-lg" style={{ bottom: `calc(${Math.max(p, 2)}% + 8px)`, left: "50%" }}>
                    <span className="block truncate font-semibold">{s.chapter_test || "Test"}</span>
                    <span className="block tabular-nums text-white/80">{s.score} / {s.total_marks} marks · {p}%</span>
                    <span className="block text-white/60">{fmtDate(s.created_at)}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <p className="mt-2 pl-8 text-xs text-slate-400">Your last {recent.length} test{recent.length === 1 ? "" : "s"}, oldest to newest</p>
    </div>
  );
}

function BannerCarousel({ banners }: { banners: Home["banners"] }) {
  const list = banners.filter((b) => b.image_url && b.status !== "INACTIVE");
  const [i, setI] = useState(0);
  useEffect(() => {
    if (list.length < 2) return;
    const t = window.setInterval(() => setI((x) => (x + 1) % list.length), 5000);
    return () => window.clearInterval(t);
  }, [list.length]);
  if (!list.length) return null;
  return (
    <div className="relative overflow-hidden rounded-2xl bg-slate-200 shadow-sm">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={resolveFileUrl(list[i].image_url)} alt={list[i].name} className="aspect-[4/1] w-full object-cover" />
      {list.length > 1 && (
        <>
          <button type="button" onClick={() => setI((i - 1 + list.length) % list.length)} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-1.5 shadow hover:bg-white" aria-label="Previous banner"><ChevronLeft size={16} /></button>
          <button type="button" onClick={() => setI((i + 1) % list.length)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/80 p-1.5 shadow hover:bg-white" aria-label="Next banner"><ChevronRight size={16} /></button>
        </>
      )}
    </div>
  );
}

export default function StudentDashboard() {
  const { student, base } = usePortal();
  const home = useStudentData<Home>("/home");
  const mine = useStudentData<Paged<Course>>("/my-courses");
  const scores = useStudentData<Paged<Score>>("/scores?per_page=50");
  const seminars = useStudentData<Paged<Seminar>>("/seminars?per_page=50");
  const assignments = useStudentData<Assignments>("/assignments");
  const doubts = useStudentData<Paged<Doubt>>("/doubts?per_page=100");
  const notices = useStudentData<Paged<Notice>>("/notifications?per_page=5");

  const scoreList = scores.data?.items || [];
  const avg = scoreList.length ? Math.round(scoreList.reduce((n, s) => n + pct(s.score, s.total_marks), 0) / scoreList.length) : null;
  const best = scoreList.length ? Math.max(...scoreList.map((s) => pct(s.score, s.total_marks))) : null;
  const answered = (doubts.data?.items || []).filter((d) => d.teacher_reply || d.ai_answer).length;

  const now = Date.now();
  const upcoming = (seminars.data?.items || [])
    .filter((s) => { const d = toDate(s.scheduled_at); return d && d.getTime() > now - 2 * 3600_000; })
    .sort((a, b) => (toDate(a.scheduled_at)!.getTime() - toDate(b.scheduled_at)!.getTime()))
    .slice(0, 3);
  const pending = [
    ...(assignments.data?.test_assignments || []).filter((a) => !a.my_result).map((a) => ({ id: `t${a.id}`, title: a.title, due: a.due_date, kind: "Test" as const, href: a.test_series_id ? `${base}/tests/${a.test_series_id}?assignment=${a.id}` : `${base}/assignments` })),
    ...(assignments.data?.video_assignments || []).filter((a) => !a.my_submission).map((a) => ({ id: `v${a.id}`, title: a.title, due: a.due_date, kind: "Video" as const, href: `${base}/assignments?tab=video` })),
  ].sort((a, b) => (toDate(a.due)?.getTime() ?? Infinity) - (toDate(b.due)?.getTime() ?? Infinity)).slice(0, 4);

  const firstName = student.name.split(" ")[0];
  const stats = [
    { label: "Enrolled courses", value: mine.data ? String(mine.data.items.length) : "–", icon: BookOpen },
    { label: "Tests taken", value: scores.data ? String(scoreList.length) : "–", icon: ClipboardList },
    { label: "Average score", value: avg === null ? "–" : `${avg}%`, icon: Target },
    { label: "Doubts answered", value: doubts.data ? `${answered}/${doubts.data.items.length}` : "–", icon: MessageCircleQuestion },
  ];
  const tiles = [
    { label: "Live classes", href: "/live", icon: CalendarClock, hint: upcoming.length ? `${upcoming.length} upcoming` : "Schedule", tint: "#6366f1" },
    { label: "Videos", href: "/videos", icon: Video, hint: "Watch lessons", tint: "#ef4444" },
    { label: "Library", href: "/library", icon: Library, hint: "Notes & papers", tint: "#0ea5e9" },
    { label: "Tests", href: "/tests", icon: ClipboardList, hint: `${home.data?.test_series.length ?? 0} available`, tint: "#10b981" },
    { label: "Assignments", href: "/assignments", icon: ClipboardCheck, hint: pending.length ? `${pending.length} to do` : "All done", tint: "#f59e0b" },
    { label: "Progress", href: "/performance", icon: TrendingUp, hint: avg === null ? "No tests yet" : `Avg ${avg}%`, tint: "#8b5cf6" },
    { label: "Ask doubt", href: "/doubts", icon: MessageCircleQuestion, hint: "Get help fast", tint: "#ec4899" },
    { label: "Teachers", href: "/teachers", icon: Users, hint: "Meet faculty", tint: "#14b8a6" },
  ];

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-8" style={{ background: "linear-gradient(130deg, color-mix(in srgb, var(--site) 80%, black) 0%, var(--site) 55%, color-mix(in srgb, var(--site) 65%, #8b5cf6) 100%)" }}>
        <div aria-hidden className="hero-grid absolute inset-0 opacity-40" />
        <div aria-hidden className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium ring-1 ring-inset ring-white/25">
              <Sparkles size={13} aria-hidden /> {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
            </p>
            <h1 className="mt-3 text-2xl font-bold leading-tight sm:text-4xl">{greeting()}, {firstName}!</h1>
            <p className="mt-1.5 max-w-md text-sm text-white/80 sm:mt-2 sm:text-base">
              {pending.length
                ? `You have ${pending.length} assignment${pending.length === 1 ? "" : "s"} waiting. Small steps every day add up.`
                : upcoming.length ? `Your next live class is "${upcoming[0].title}". See you there!` : "Keep up the great work — consistency beats intensity."}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-5 sm:flex sm:flex-wrap">
              <Link href={mine.data?.items[0] ? `${base}/courses/${mine.data.items[0].id}` : `${base}/courses`} className="tap inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-white px-2 text-sm sm:gap-2 sm:px-4 font-semibold shadow-sm transition hover:bg-white/90 sm:h-10" style={{ color: "var(--site)" }}>
                <PlayCircle size={16} aria-hidden /> {mine.data?.items[0] ? "Continue" : "Courses"}<span className="hidden sm:inline">{mine.data?.items[0] ? " learning" : ""}</span>
              </Link>
              <Link href={`${base}/tests`} className="tap inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-white/40 px-2 text-sm sm:gap-2 sm:px-4 font-semibold text-white transition hover:bg-white/10 sm:h-10">
                <ClipboardList size={16} aria-hidden /> Take a test
              </Link>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {stats.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.label} className="rounded-2xl bg-white/10 p-3 ring-1 ring-inset ring-white/20 backdrop-blur-sm sm:p-4">
                  <dt className="flex items-center gap-1.5 text-[11px] font-medium text-white/75 sm:text-xs"><Icon size={14} aria-hidden /> {s.label}</dt>
                  <dd className="mt-1 text-xl font-bold tabular-nums sm:mt-1.5 sm:text-2xl">{s.value}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      </section>

      {home.data && <BannerCarousel banners={home.data.banners} />}

      {/* Quick access: app-icon grid */}
      <nav aria-label="Quick access" className="grid grid-cols-4 gap-x-2 gap-y-4 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 lg:grid-cols-8 lg:gap-3 lg:p-5">
        {tiles.map((t) => {
          const Icon = t.icon;
          return (
            <Link key={t.label} href={base + t.href} className="tap group flex flex-col items-center gap-1.5 rounded-2xl text-center lg:p-2 lg:hover:bg-slate-50">
              <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl text-white shadow-sm transition group-hover:scale-105" style={{ background: `linear-gradient(145deg, ${t.tint}, ${t.tint}d9)` }}>
                <Icon size={23} aria-hidden />
              </span>
              <span className="text-[12px] font-semibold leading-tight text-slate-800 lg:text-[13px]">{t.label}</span>
              <span className="-mt-1 hidden text-[11px] text-slate-500 lg:block">{t.hint}</span>
            </Link>
          );
        })}
      </nav>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Continue learning */}
        <Panel title="Continue learning" icon={BookOpen} action={<SeeAll href={`${base}/courses`} />} className="lg:col-span-2">
          {!mine.data ? (
            <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-40" /><Skeleton className="h-40" /></div>
          ) : mine.data.items.length === 0 ? (
            <Empty icon={BookOpen} title="You haven't enrolled yet" text="Pick a course to unlock lessons, notes and tests." action={<BrandLink href={`${base}/courses`}>Explore courses</BrandLink>} />
          ) : (
            <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0">
              {mine.data.items.slice(0, 6).map((c) => (
                <Link key={c.id} href={`${base}/courses/${c.id}`} className="tap group flex w-[78%] shrink-0 snap-start gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-[var(--site)] hover:shadow-sm sm:w-auto">
                  <CourseThumb course={c} className="h-20 w-28 shrink-0 rounded-lg" />
                  <div className="flex min-w-0 flex-col">
                    <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{c.title}</h3>
                    <span className="mt-auto inline-flex items-center gap-1 text-xs font-semibold" style={{ color: "var(--site)" }}>
                      Resume <ArrowRight size={12} className="transition group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </Panel>

        {/* Up next */}
        <Panel title="Up next" icon={CalendarClock} bodyClass="p-2">
          {!seminars.data || !assignments.data ? (
            <div className="space-y-2 p-3"><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
          ) : upcoming.length + pending.length === 0 ? (
            <Empty icon={Flame} title="You're all caught up" text="No live classes or assignments due." />
          ) : (
            <ul>
              {upcoming.map((s) => {
                const d = toDate(s.scheduled_at)!;
                return (
                  <li key={`s${s.id}`}>
                    <Link href={`${base}/live`} className="flex items-center gap-3 tap rounded-xl p-3 hover:bg-slate-50 active:bg-slate-100">
                      <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl text-white" style={{ background: "var(--site)" }}>
                        <span className="text-[10px] font-semibold uppercase leading-none">{d.toLocaleString("en-IN", { month: "short" })}</span>
                        <span className="text-lg font-bold leading-none">{d.getDate()}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{s.title}</span>
                        <span className="block text-xs text-slate-500">Live class · {d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
              {pending.map((a) => {
                const days = daysUntil(a.due);
                return (
                  <li key={a.id}>
                    <Link href={a.href} className="flex items-center gap-3 tap rounded-xl p-3 hover:bg-slate-50 active:bg-slate-100">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                        {a.kind === "Test" ? <ClipboardList size={20} aria-hidden /> : <Video size={20} aria-hidden />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{a.title}</span>
                        <span className="mt-0.5 block">
                          {days === null ? <StatusPill tone="muted">No due date</StatusPill>
                            : days < 0 ? <StatusPill tone="bad">Overdue</StatusPill>
                            : days <= 2 ? <StatusPill tone="warn">{days === 0 ? "Due today" : `Due in ${days} day${days === 1 ? "" : "s"}`}</StatusPill>
                            : <StatusPill tone="muted">Due {fmtDate(a.due)}</StatusPill>}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Your progress" icon={TrendingUp} action={<SeeAll href={`${base}/performance`} label="Details" />} className="lg:col-span-2">
          {!scores.data ? <Skeleton className="h-48" /> : scoreList.length === 0 ? (
            <Empty icon={Target} title="No test results yet" text="Take your first test to see your progress here." action={<BrandLink href={`${base}/tests`}>Start a test</BrandLink>} />
          ) : (
            <div className="grid gap-6 sm:grid-cols-[150px_1fr]">
              <dl className="grid grid-cols-3 gap-3 sm:grid-cols-1">
                <div><dt className="text-xs text-slate-500">Average</dt><dd className="text-2xl font-bold tabular-nums">{avg}%</dd></div>
                <div><dt className="text-xs text-slate-500">Best</dt><dd className="text-2xl font-bold tabular-nums">{best}%</dd></div>
                <div><dt className="text-xs text-slate-500">Attempts</dt><dd className="text-2xl font-bold tabular-nums">{scoreList.length}</dd></div>
              </dl>
              <ScoreTrend scores={scoreList} />
            </div>
          )}
        </Panel>

        <Panel title="Notifications" icon={Newspaper} action={<SeeAll href={`${base}/notifications`} />} bodyClass="p-2">
          {!notices.data ? <div className="space-y-2 p-3"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
            : notices.data.items.length === 0 ? <Empty title="Nothing new" text="Announcements from your institute appear here." />
            : (
              <ul>
                {notices.data.items.slice(0, 4).map((n) => (
                  <li key={n.id} className="tap rounded-xl p-3 hover:bg-slate-50 active:bg-slate-100">
                    <p className="text-sm font-semibold">{n.title}</p>
                    {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{n.body}</p>}
                    <p className="mt-1 text-[11px] text-slate-400">{fmtDate(n.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Practice tests" icon={ClipboardCheck} action={<SeeAll href={`${base}/tests`} />} bodyClass="p-2">
          {!home.data ? <Skeleton className="m-3 h-24" /> : home.data.test_series.length === 0 ? <Empty title="No tests yet" /> : (
            <ul>
              {home.data.test_series.slice(0, 4).map((t) => (
                <li key={t.id}>
                  <Link href={`${base}/tests/${t.id}`} className="group flex items-center gap-3 tap rounded-xl p-3 hover:bg-slate-50 active:bg-slate-100">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: "color-mix(in srgb, var(--site) 12%, white)", color: "var(--site)" }}><ClipboardList size={18} aria-hidden /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{t.title}</span>
                      {t.category && <span className="block text-xs text-slate-500">{t.category}</span>}
                    </span>
                    <ArrowRight size={16} className="text-slate-400 transition group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Current affairs" icon={Newspaper} action={<SeeAll href={`${base}/news`} />} bodyClass="p-2">
          {!home.data ? <Skeleton className="m-3 h-24" /> : home.data.current_affairs.length === 0 ? <Empty title="No updates yet" /> : (
            <ul>
              {home.data.current_affairs.slice(0, 3).map((c) => (
                <li key={c.id}>
                  <Link href={`${base}/news`} className="block tap rounded-xl p-3 hover:bg-slate-50 active:bg-slate-100">
                    <span className="block text-sm font-semibold">{c.title}</span>
                    <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500">{c.content}</span>
                    <span className="mt-1 block text-[11px] text-slate-400">{fmtDate(c.published_date || c.created_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Latest jobs" icon={Briefcase} action={<SeeAll href={`${base}/news?tab=jobs`} />} bodyClass="p-2">
          {!home.data ? <Skeleton className="m-3 h-24" /> : home.data.jobs.length === 0 ? <Empty title="No job alerts yet" /> : (
            <ul>
              {home.data.jobs.slice(0, 3).map((j) => (
                <li key={j.id}>
                  <Link href={`${base}/news?tab=jobs`} className="flex items-start gap-3 tap rounded-xl p-3 hover:bg-slate-50 active:bg-slate-100">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><Briefcase size={18} aria-hidden /></span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{j.title}</span>
                      <span className="line-clamp-2 block text-xs text-slate-500">{j.description}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {!!home.data?.toppers.length && (
        <Panel title="Hall of fame" icon={Trophy}>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {home.data.toppers.map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded-xl bg-gradient-to-br from-amber-50 to-white p-3 ring-1 ring-inset ring-amber-100">
                <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: "var(--site)" }}>
                  {initials(t.student_name)}
                  <Award size={16} className="absolute -bottom-1 -right-1 rounded-full bg-amber-400 p-0.5 text-white" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{t.student_name}</span>
                  <span className="block text-xs text-slate-500">{t.exam} · Rank {t.rank}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
