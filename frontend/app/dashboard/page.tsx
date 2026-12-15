"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  CalendarRange,
  GraduationCap,
  HardDrive,
  IndianRupee,
  LifeBuoy,
  Megaphone,
  MonitorPlay,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Table2,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import {
  ApiError,
  apiFetch,
  asList,
  formatINR,
  getStoredUser,
  integrationsStatusApi,
  paymentsApi,
  toISODate,
  type DashboardStats,
  type IntegrationStatus,
  type Order,
  type Paged,
  type PaymentOrder,
  type Student,
} from "@/lib/api";
import { Badge, Button, Card, ErrorBox, Field, Input, Modal } from "@/components/ui";
import { CountUp, Reveal, useCountUp } from "@/components/motion";
import { OrderStatusBreakdown, RevenueChart } from "@/components/DashboardCharts";
import { canOpen } from "@/lib/permissions";

/** Split a formatted "Rs.1,234.50" value into its integer part + decimal suffix,
 * so the integer can count up while the final display stays byte-identical. */
function splitINR(n: number | null | undefined): { int: number; frac: string } {
  const m = /^Rs\.([\d,]+)(\.\d+)?$/.exec(formatINR(n));
  if (!m) return { int: 0, frac: "" };
  return { int: Number(m[1].replace(/,/g, "")), frac: m[2] ?? "" };
}

/** ₹ value that counts 0 → value on mount, ending on the exact formatINR string. */
function AnimatedINR({ value, start }: { value: number; start: boolean }) {
  const { int, frac } = splitINR(value);
  return (
    <span className="tnum">
      Rs.
      <CountUp value={int} start={start} />
      {frac}
    </span>
  );
}

/** Plain integer count that counts 0 → value on mount, ending on the exact String(value). */
function AnimatedCount({ value, start }: { value: number; start: boolean }) {
  const current = useCountUp(value, start);
  return <span className="tnum">{String(current)}</span>;
}

const CAROUSEL = [
  {
    icon: Sparkles,
    title: "Generate question papers instantly using AI",
    body: "Upload any PDF, TXT, XLSX, CSV, image, or DOCX file and let AI build your question paper.",
    link: "/dashboard/ai-generator",
    linkLabel: "Try AI Generator",
  },
  {
    icon: HardDrive,
    title: "Purchased storage is billed monthly and is non-refundable after allocation",
    body: "Review your video storage usage below before buying additional storage for your institute.",
    link: "/dashboard/settings",
    linkLabel: "View Storage Plan",
  },
];

const QUICK_ACTIONS: { label: string; href: string; icon: LucideIcon }[] = [
  { label: "Add Course", href: "/dashboard/courses/new", icon: Plus },
  { label: "Students", href: "/dashboard/students", icon: GraduationCap },
  { label: "AI Paper", href: "/dashboard/ai-generator", icon: Sparkles },
  { label: "Notify", href: "/dashboard/notifications", icon: Bell },
];

const PRESETS = [
  { label: "7D", days: 7 },
  { label: "30D", days: 30 },
  { label: "90D", days: 90 },
];

function daysAgo(n: number): string {
  return toISODate(new Date(Date.now() - n * 24 * 60 * 60 * 1000));
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

function relativeDay(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function orderItems(o: Order): string {
  if (Array.isArray(o.items)) return o.items.map(String).join(", ");
  return typeof o.items === "string" ? o.items : "—";
}

function orderStudent(o: Order): string {
  if (o.student_name) return o.student_name;
  if (typeof o.student === "string") return o.student;
  return o.student?.name || "—";
}

const STATUS_TONE: Record<string, "green" | "amber" | "red" | "slate"> = {
  SUCCESS: "green",
  PENDING: "amber",
  FAILED: "red",
  REFUNDED: "slate",
};

/** Avatar tints cycle by id so a student keeps the same colour across reloads. */
const AVATAR_TINTS = [
  "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
];

type Kpi = { label: string; num: number; kind: "inr" | "plain"; sub: string; icon: LucideIcon; tint: string; href?: string };

export default function DashboardPage() {
  const [user, setUser] = useState<ReturnType<typeof getStoredUser>>(null);
  const [startDate, setStartDate] = useState(daysAgo(6));
  const [endDate, setEndDate] = useState(toISODate(new Date()));
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [slide, setSlide] = useState(0);
  const [chartView, setChartView] = useState<"chart" | "table">("chart");
  const [recentOrders, setRecentOrders] = useState<Order[] | null>(null);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [newStudents, setNewStudents] = useState<Student[] | null>(null);
  // A feed is hidden (not an error) when the user's role lacks its permission.
  const [ordersHidden, setOrdersHidden] = useState(false);
  const [studentsHidden, setStudentsHidden] = useState(false);
  const [studentsError, setStudentsError] = useState<string | null>(null);
  const [gwStatus, setGwStatus] = useState<IntegrationStatus | null>(null);
  const [payModal, setPayModal] = useState<"wallet" | "storage" | null>(null);
  const [payAmount, setPayAmount] = useState("500");
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [payOrder, setPayOrder] = useState<PaymentOrder | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyResult, setVerifyResult] = useState<string | null>(null);
  const [barsIn, setBarsIn] = useState(false);

  // Read the stored user after mount so server and client markup match.
  useEffect(() => { setUser(getStoredUser()); }, []);

  // Animate the storage bar width from 0 once stats arrive (CSS transition).
  useEffect(() => {
    if (!stats) return;
    const raf = requestAnimationFrame(() => setBarsIn(true));
    return () => cancelAnimationFrame(raf);
  }, [stats]);

  const load = useCallback(async (start: string, end: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<DashboardStats>(
        `/dashboard/stats?start_date=${encodeURIComponent(start)}&end_date=${encodeURIComponent(end)}`
      );
      setStats(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load dashboard statistics.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Activity feeds and gateway status don't depend on the date range: load once.
  const loadActivity = useCallback(async () => {
    const [orders, students, gw] = await Promise.allSettled([
      apiFetch<Paged<Order> | Order[]>("/orders?per_page=5"),
      apiFetch<Paged<Student> | Student[]>("/students?per_page=5&sort=newest"),
      integrationsStatusApi.get(),
    ]);
    const forbidden = (r: PromiseSettledResult<unknown>) => r.status === "rejected" && r.reason instanceof ApiError && r.reason.status === 403;
    setOrdersHidden(forbidden(orders));
    setStudentsHidden(forbidden(students));
    if (orders.status === "fulfilled") { setRecentOrders(asList(orders.value).items.slice(0, 5)); setOrdersError(null); }
    else if (!forbidden(orders)) setOrdersError(orders.reason instanceof Error ? orders.reason.message : "Could not load recent orders.");
    if (students.status === "fulfilled") { setNewStudents(asList(students.value).items.slice(0, 5)); setStudentsError(null); }
    else if (!forbidden(students)) setStudentsError(students.reason instanceof Error ? students.reason.message : "Could not load students.");
    setGwStatus(gw.status === "fulfilled" ? gw.value : null); // gateway card falls back to "status unavailable"
  }, []);

  useEffect(() => { load(startDate, endDate); loadActivity(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- initial load only; Apply re-fetches
  useEffect(() => {
    const t = setInterval(() => setSlide((s) => (s + 1) % CAROUSEL.length), 6000);
    return () => clearInterval(t);
  }, []);

  function applyPreset(days: number) {
    const s = daysAgo(days - 1);
    const e = toISODate(new Date());
    setStartDate(s);
    setEndDate(e);
    load(s, e);
  }
  const activePreset = endDate === toISODate(new Date()) ? PRESETS.find((p) => daysAgo(p.days - 1) === startDate)?.days : undefined;

  function openPayModal(kind: "wallet" | "storage") {
    setPayModal(kind);
    setPayAmount(kind === "wallet" ? "500" : "999");
    setPayError(null);
    setPayOrder(null);
    setVerifyResult(null);
  }

  async function createPaymentOrder() {
    if (!payModal) return;
    const amount = Number(payAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPayError("Enter a valid amount greater than 0.");
      return;
    }
    setPayBusy(true);
    setPayError(null);
    setVerifyResult(null);
    try {
      const order = await paymentsApi.createOrder({ item_type: payModal, amount });
      setPayOrder(order);
    } catch (e) {
      setPayError(e instanceof Error ? e.message : "Could not create the payment order.");
    } finally { setPayBusy(false); }
  }

  async function verifyPayment() {
    const orderId = payOrder?.order_id ?? payOrder?.cashfree_order_id;
    if (!orderId) return;
    setVerifyBusy(true);
    setVerifyResult(null);
    try {
      const res = await paymentsApi.verifyReturn(orderId);
      const status = String(res.payment_status || res.status || "unknown");
      setVerifyResult(`Payment status: ${status}.`);
      if (status.toUpperCase() === "SUCCESS" || status.toUpperCase() === "PAID") { load(startDate, endDate); loadActivity(); }
    } catch (e) {
      setVerifyResult(e instanceof Error ? e.message : "Could not verify the payment yet.");
    } finally { setVerifyBusy(false); }
  }

  const storageMb = stats?.video_storage_mb ?? 0;
  const limitGb = stats?.video_storage_limit_gb ?? 1024;
  const limitMb = limitGb * 1024;
  const storagePct = limitMb > 0 ? Math.min(100, (storageMb / limitMb) * 100) : 0;
  const gw = stats?.payment_gateway;
  const cashfreeConfigured = gwStatus?.cashfree?.configured === true;
  const cashfreeEnv = gwStatus?.cashfree?.env;
  const series = stats?.revenue_series ?? [];
  const rangeRevenue = series.reduce((s, p) => s + p.amount, 0);
  const rangePaidOrders = series.reduce((s, p) => s + p.orders, 0);
  const start = !!stats;

  const primary: Kpi[] = [
    { label: "Today's Earnings", num: stats?.todays_earnings ?? 0, kind: "inr", sub: "Online & offline", icon: IndianRupee, tint: "bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-900/60", href: "/dashboard/orders" },
    { label: "Earnings in Range", num: stats?.total_earnings ?? 0, kind: "inr", sub: "Paid orders, selected dates", icon: TrendingUp, tint: "bg-sky-50 text-sky-600 ring-sky-100 dark:bg-sky-950/60 dark:text-sky-400 dark:ring-sky-900/60", href: "/dashboard/orders" },
    { label: "Students Joined", num: stats?.recently_joined ?? 0, kind: "plain", sub: "Selected dates", icon: UserPlus, tint: "bg-violet-50 text-violet-600 ring-violet-100 dark:bg-violet-950/60 dark:text-violet-400 dark:ring-violet-900/60", href: "/dashboard/students" },
    { label: "Total Orders", num: stats?.total_orders ?? 0, kind: "plain", sub: "All time", icon: ShoppingCart, tint: "bg-amber-50 text-amber-600 ring-amber-100 dark:bg-amber-950/60 dark:text-amber-400 dark:ring-amber-900/60", href: "/dashboard/orders" },
  ];
  const secondary: Kpi[] = [
    { label: "Students", num: stats?.total_students ?? 0, kind: "plain", sub: "Registered", icon: GraduationCap, tint: "text-sky-600 dark:text-sky-400", href: "/dashboard/students" },
    { label: "Courses", num: stats?.total_courses ?? 0, kind: "plain", sub: "Published & draft", icon: BookOpen, tint: "text-violet-600 dark:text-violet-400", href: "/dashboard/courses" },
    { label: "Teachers", num: stats?.total_teachers ?? 0, kind: "plain", sub: "On your team", icon: Users, tint: "text-emerald-600 dark:text-emerald-400", href: "/dashboard/teachers" },
    { label: "Classes Taken", num: stats?.total_classes_taken ?? 0, kind: "plain", sub: "Course enrolments", icon: MonitorPlay, tint: "text-rose-600 dark:text-rose-400" },
  ];

  // Staff without the "Purchases" permission get no money figures (the API zeroes
  // them too): they see people/course counts instead of earnings.
  const showMoney = stats?.financials_visible !== false;
  const staffPrimary: Kpi[] = [
    { ...secondary[0], tint: "bg-sky-50 text-sky-600 ring-sky-100 dark:bg-sky-950/60 dark:text-sky-400 dark:ring-sky-900/60" },
    { ...secondary[1], tint: "bg-violet-50 text-violet-600 ring-violet-100 dark:bg-violet-950/60 dark:text-violet-400 dark:ring-violet-900/60" },
    { ...secondary[2], tint: "bg-emerald-50 text-emerald-600 ring-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-900/60" },
    { ...secondary[3], tint: "bg-rose-50 text-rose-600 ring-rose-100 dark:bg-rose-950/60 dark:text-rose-400 dark:ring-rose-900/60" },
  ];
  const kpis = showMoney ? primary : staffPrimary;

  const Slide = CAROUSEL[slide];
  const SlideIcon = Slide.icon;
  const todayLabel = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="space-y-6">
      {/* ---------------- Hero ---------------- */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-700 to-indigo-600 text-white shadow-lg shadow-brand-900/10">
        <div aria-hidden className="hero-grid absolute inset-0" />
        <div aria-hidden className="absolute -right-16 -top-24 h-72 w-72 rounded-full bg-indigo-400/30 blur-3xl" />
        <div aria-hidden className="absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-6 p-6 sm:p-8">
          <div className="min-w-0 max-w-xl">
            <p className="text-[13px] font-medium text-white/70">{todayLabel}</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-[28px]">
              {greeting()}, {user?.tenant_name || user?.username || "there"}
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-white/75">
              {showMoney
                ? "Track your earnings, manage your courses and take control of your app — all from one place."
                : "Here’s what’s happening across your courses and students today."}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {QUICK_ACTIONS.filter((a) => !Array.isArray(user?.permissions) || canOpen(user, a.href)).map((a) => {
                const Icon = a.icon;
                return (
                  <Link
                    key={a.href}
                    href={a.href}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-[13px] font-medium text-white ring-1 ring-inset ring-white/20 backdrop-blur transition hover:bg-white/20"
                  >
                    <Icon size={15} aria-hidden /> {a.label}
                  </Link>
                );
              })}
            </div>
          </div>

          {showMoney && (
          <div className="w-full rounded-xl bg-white/10 p-4 ring-1 ring-inset ring-white/20 backdrop-blur sm:w-auto sm:min-w-[240px]">
            <div className="flex items-center gap-2 text-[12px] font-medium uppercase tracking-wider text-white/70">
              <Wallet size={14} aria-hidden /> Wallet balance
            </div>
            <p className="mt-1.5 text-[28px] font-semibold leading-9">
              <AnimatedINR value={stats?.wallet_balance ?? 0} start={start} />
            </p>
            <div className="mt-3 flex gap-2">
              <Button variant="inverse" className="h-8 flex-1 px-3 text-[13px]" onClick={() => openPayModal("wallet")} title="Top up wallet via Cashfree">
                <Plus size={14} aria-hidden /> Top up
              </Button>
              <Link href="/dashboard/coming-soon?feature=Help%20%26%20Support" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-white ring-1 ring-inset ring-white/40 transition hover:bg-white/10">
                <LifeBuoy size={14} aria-hidden /> Help
              </Link>
            </div>
          </div>
          )}
        </div>
      </section>

      {/* ---------------- Updates strip ---------------- */}
      <Card className="relative overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 p-4 sm:px-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-sm">
            <Megaphone size={18} aria-hidden />
          </span>
          <div key={slide} className="motion-fade-in min-w-[12rem] flex-1">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
              <SlideIcon size={12} aria-hidden /> Updates &amp; News
            </p>
            <p className="mt-0.5 font-semibold text-stone-900 dark:text-stone-100">{Slide.title}</p>
            <p className="text-[13px] text-stone-500 dark:text-stone-400">{Slide.body}</p>
          </div>
          <div className="flex w-full items-center justify-between gap-4 sm:w-auto">
            <Link href={Slide.link} className="inline-flex items-center gap-1 text-[13px] font-semibold text-indigo-600 hover:underline dark:text-indigo-300">
              {Slide.linkLabel} <ArrowRight size={14} aria-hidden />
            </Link>
            <div className="flex gap-1.5">
              {CAROUSEL.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setSlide(i)}
                  aria-label={`Show update ${i + 1}`}
                  aria-current={i === slide}
                  className={`h-1.5 rounded-full transition-all duration-300 ${i === slide ? "w-5 bg-indigo-600 dark:bg-indigo-300" : "w-1.5 bg-stone-300 dark:bg-stone-700"}`}
                />
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* ---------------- Filters (dates only affect money + sign-up figures) ---------------- */}
      {showMoney && (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight text-stone-900 dark:text-stone-100">Overview</h2>
          <p className="text-[13px] text-stone-500 dark:text-stone-400">Earnings and sign-ups for the dates you pick.</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="inline-flex rounded-lg border border-stone-200 bg-white p-0.5 dark:border-stone-800 dark:bg-stone-900" role="group" aria-label="Date range presets">
            {PRESETS.map((p) => (
              <button
                key={p.days}
                onClick={() => applyPreset(p.days)}
                aria-pressed={activePreset === p.days}
                className={`h-8 rounded-md px-3 text-[13px] font-medium transition ${activePreset === p.days ? "bg-brand-700 text-white shadow-sm" : "text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"}`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <form
            className="flex w-full min-w-0 items-center gap-2 sm:w-auto"
            onSubmit={(e) => { e.preventDefault(); load(startDate, endDate); }}
          >
            <CalendarRange size={16} className="hidden text-stone-400 sm:block" aria-hidden />
            <Input type="date" value={startDate} max={endDate} onChange={(e) => setStartDate(e.target.value)} aria-label="Start date" className="h-9 min-w-0 flex-1 sm:h-9 sm:w-[140px] sm:flex-none" />
            <span className="text-stone-400" aria-hidden>–</span>
            <Input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} aria-label="End date" className="h-9 min-w-0 flex-1 sm:h-9 sm:w-[140px] sm:flex-none" />
            <Button type="submit" disabled={loading}>{loading ? "Loading..." : "Apply"}</Button>
          </form>
        </div>
      </div>
      )}

      <ErrorBox message={error} />

      {/* ---------------- KPI cards ---------------- */}
      <div className={`grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 transition-opacity duration-300 ${loading && stats ? "opacity-60" : "opacity-100"}`}>
        {kpis.map((c, i) => {
          const Icon = c.icon;
          const body = (
            <Card className="group relative h-full overflow-hidden p-4 transition-all sm:p-5 duration-300 hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-start justify-between">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ring-inset ${c.tint}`}>
                  <Icon size={19} aria-hidden />
                </span>
                {c.href && <ArrowUpRight size={16} className="text-stone-300 transition group-hover:text-stone-500 dark:text-stone-600 dark:group-hover:text-stone-400" aria-hidden />}
              </div>
              <p className="mt-4 text-[13px] font-medium text-stone-500 dark:text-stone-400">{c.label}</p>
              <p className="mt-1 text-[21px] font-semibold leading-8 sm:text-[26px] tracking-tight text-stone-900 dark:text-stone-100">
                {loading && !stats ? <span className="motion-skeleton inline-block h-7 w-24 rounded" /> : c.kind === "inr" ? <AnimatedINR value={c.num} start={start} /> : <AnimatedCount value={c.num} start={start} />}
              </p>
              <p className="mt-1 text-xs text-stone-400 dark:text-stone-500">{c.sub}</p>
            </Card>
          );
          return (
            <Reveal key={c.label} delay={Math.min(i * 50, 200)} className="h-full">
              {c.href ? <Link href={c.href} className="block h-full rounded-[10px]">{body}</Link> : body}
            </Reveal>
          );
        })}
      </div>

      {/* ---------------- Revenue chart + order status ---------------- */}
      {showMoney && (
      <div className="grid gap-4 lg:grid-cols-3">
        <Reveal delay={50} className="h-full lg:col-span-2">
          <Card className="h-full p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-[13px] font-medium text-stone-500 dark:text-stone-400">
                  <BarChart3 size={15} aria-hidden /> Revenue
                </p>
                <p className="mt-1 text-[22px] font-semibold tracking-tight text-stone-900 dark:text-stone-100">
                  <AnimatedINR value={rangeRevenue} start={start} />
                </p>
                <p className="text-xs text-stone-400 dark:text-stone-500">
                  {rangePaidOrders} paid order{rangePaidOrders === 1 ? "" : "s"} · {series.length} day{series.length === 1 ? "" : "s"}
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-stone-200 p-0.5 dark:border-stone-800" role="group" aria-label="Revenue view">
                <button onClick={() => setChartView("chart")} aria-pressed={chartView === "chart"} className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[12px] font-medium transition ${chartView === "chart" ? "bg-stone-100 text-stone-900 dark:bg-stone-800 dark:text-stone-100" : "text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200"}`}>
                  <BarChart3 size={13} aria-hidden /> Chart
                </button>
                <button onClick={() => setChartView("table")} aria-pressed={chartView === "table"} className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[12px] font-medium transition ${chartView === "table" ? "bg-stone-100 text-stone-900 dark:bg-stone-800 dark:text-stone-100" : "text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200"}`}>
                  <Table2 size={13} aria-hidden /> Table
                </button>
              </div>
            </div>
            <div className="mt-4">
              {loading && !stats ? (
                <div className="motion-skeleton h-[248px] w-full rounded-lg" />
              ) : series.length === 0 ? (
                <p className="py-16 text-center text-[13px] text-stone-500 dark:text-stone-400">No revenue data for this range.</p>
              ) : rangeRevenue === 0 && chartView === "chart" ? (
                <div className="flex h-[248px] flex-col items-center justify-center rounded-lg border border-dashed border-stone-200 text-center dark:border-stone-800">
                  <BarChart3 size={22} className="text-stone-300 dark:text-stone-600" aria-hidden />
                  <p className="mt-2 text-[13px] font-medium text-stone-600 dark:text-stone-300">No paid orders between these dates</p>
                  <p className="text-xs text-stone-400 dark:text-stone-500">Try a wider range, like 30D or 90D.</p>
                </div>
              ) : (
                <RevenueChart data={series} view={chartView} />
              )}
            </div>
          </Card>
        </Reveal>

        <Reveal delay={100} className="h-full">
          <Card className="flex h-full flex-col p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="flex items-center gap-2 text-[13px] font-medium text-stone-500 dark:text-stone-400">
                  <ShoppingCart size={15} aria-hidden /> Order status
                </p>
                <p className="mt-1 text-[22px] font-semibold tracking-tight text-stone-900 dark:text-stone-100">
                  <AnimatedCount value={stats?.total_orders ?? 0} start={start} /> <span className="text-sm font-medium text-stone-400">orders</span>
                </p>
                <p className="text-xs text-stone-400 dark:text-stone-500">All time</p>
              </div>
              <Link href="/dashboard/orders" className="text-[13px] font-medium text-brand-700 hover:underline dark:text-brand-300">View all</Link>
            </div>
            <div className="mt-5 flex-1">
              {loading && !stats ? <div className="motion-skeleton h-28 w-full rounded-lg" /> : <OrderStatusBreakdown counts={stats?.order_status_counts ?? {}} />}
            </div>
            {(stats?.order_status_counts?.PENDING ?? 0) > 0 && (
              <Link
                href="/dashboard/orders"
                className="mt-4 flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-3 text-[13px] transition hover:bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/30 dark:hover:bg-amber-950/50"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
                  <ShoppingCart size={15} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-stone-900 dark:text-stone-100">
                    {stats?.order_status_counts?.PENDING} pending order{stats?.order_status_counts?.PENDING === 1 ? "" : "s"}
                  </span>
                  <span className="block text-xs text-stone-500 dark:text-stone-400">Follow up so the student can finish paying</span>
                </span>
                <ArrowRight size={15} className="shrink-0 text-stone-400" aria-hidden />
              </Link>
            )}
          </Card>
        </Reveal>
      </div>
      )}

      {/* ---------------- Secondary stats ---------------- */}
      {showMoney && (
      <Card className="grid grid-cols-2 divide-stone-100 dark:divide-stone-800 lg:grid-cols-4 lg:divide-x">
        {secondary.map((c) => {
          const Icon = c.icon;
          const inner = (
            <div className="flex items-center gap-3 p-4 sm:px-5">
              <Icon size={20} className={`shrink-0 ${c.tint}`} aria-hidden />
              <div className="min-w-0">
                <p className="text-[20px] font-semibold leading-7 tracking-tight text-stone-900 dark:text-stone-100">
                  <AnimatedCount value={c.num} start={start} />
                </p>
                <p className="truncate text-xs text-stone-500 dark:text-stone-400">{c.label} · {c.sub}</p>
              </div>
            </div>
          );
          return c.href ? (
            <Link key={c.label} href={c.href} className="transition-colors hover:bg-stone-50 dark:hover:bg-stone-800/50">{inner}</Link>
          ) : (
            <div key={c.label}>{inner}</div>
          );
        })}
      </Card>
      )}

      {/* ---------------- Activity ---------------- */}
      {!(ordersHidden && studentsHidden) && (
      <div className="grid gap-4 lg:grid-cols-3">
        {!ordersHidden && (
        <Reveal delay={50} className="h-full lg:col-span-2">
          <Card className="h-full overflow-hidden">
            <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4 dark:border-stone-800">
              <div>
                <p className="font-semibold text-stone-900 dark:text-stone-100">Recent orders</p>
                <p className="text-xs text-stone-500 dark:text-stone-400">Latest purchases across all courses</p>
              </div>
              <Link href="/dashboard/orders" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:underline dark:text-brand-300">
                All orders <ArrowRight size={14} aria-hidden />
              </Link>
            </div>
            {ordersError ? (
              <div className="p-5"><ErrorBox message={ordersError} /></div>
            ) : recentOrders === null ? (
              <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <div key={i} className="motion-skeleton h-9 rounded" />)}</div>
            ) : recentOrders.length === 0 ? (
              <p className="p-10 text-center text-[13px] text-stone-500 dark:text-stone-400">No orders yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-[13px]">
                  <thead className="bg-stone-50/70 text-[11px] uppercase tracking-wider text-stone-500 dark:bg-stone-900 dark:text-stone-400">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Student</th>
                      <th className="px-3 py-2.5 font-medium">Course</th>
                      <th className="px-3 py-2.5 font-medium">Date</th>
                      <th className="px-3 py-2.5 font-medium">Status</th>
                      <th className="px-5 py-2.5 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {recentOrders.map((o) => {
                      const name = orderStudent(o);
                      const status = String(o.status || "—").toUpperCase();
                      return (
                        <tr key={String(o.id)} className="transition-colors hover:bg-stone-50 dark:hover:bg-stone-800/40">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2.5">
                              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${AVATAR_TINTS[Number(o.student_id ?? o.id) % AVATAR_TINTS.length || 0]}`}>{initials(name)}</span>
                              <span className="font-medium text-stone-900 dark:text-stone-100">{name}</span>
                            </div>
                          </td>
                          <td className="max-w-[200px] truncate px-3 py-3 text-stone-600 dark:text-stone-300" title={orderItems(o)}>{orderItems(o)}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-stone-500 dark:text-stone-400">{relativeDay(o.created_at || o.date)}</td>
                          <td className="px-3 py-3"><Badge tone={STATUS_TONE[status] ?? "slate"}>{status}</Badge></td>
                          <td className="tnum px-5 py-3 text-right font-semibold text-stone-900 dark:text-stone-100">{formatINR(o.amount ?? o.total_amount)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </Reveal>
        )}

        {!studentsHidden && (
        <Reveal delay={100} className={`h-full ${ordersHidden ? "lg:col-span-3" : ""}`}>
          <Card className="h-full overflow-hidden">
            <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4 dark:border-stone-800">
              <div>
                <p className="font-semibold text-stone-900 dark:text-stone-100">New students</p>
                <p className="text-xs text-stone-500 dark:text-stone-400">Most recent sign-ups</p>
              </div>
              <Link href="/dashboard/students" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:underline dark:text-brand-300">
                All <ArrowRight size={14} aria-hidden />
              </Link>
            </div>
            {studentsError ? (
              <div className="p-5"><ErrorBox message={studentsError} /></div>
            ) : newStudents === null ? (
              <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <div key={i} className="motion-skeleton h-10 rounded" />)}</div>
            ) : newStudents.length === 0 ? (
              <p className="p-10 text-center text-[13px] text-stone-500 dark:text-stone-400">No students yet.</p>
            ) : (
              <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                {newStudents.map((s) => {
                  const name = s.name || s.full_name || "Unnamed student";
                  const place = [s.city, s.state].filter(Boolean).join(", ");
                  return (
                    <li key={String(s.id)}>
                      <Link href={`/dashboard/students/${s.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-stone-50 dark:hover:bg-stone-800/40">
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${AVATAR_TINTS[Number(s.id) % AVATAR_TINTS.length || 0]}`}>{initials(name)}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-stone-900 dark:text-stone-100">{name}</p>
                          <p className="truncate text-xs text-stone-500 dark:text-stone-400">{place || s.email || "—"}</p>
                        </div>
                        <span className="shrink-0 text-xs text-stone-400 dark:text-stone-500">{relativeDay(s.signup_date || s.created_at)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </Reveal>
        )}
      </div>
      )}

      {/* ---------------- Storage + gateway ---------------- */}
      {showMoney && (
      <div className="grid gap-4 lg:grid-cols-2">
        <Reveal delay={50} className="h-full">
          <Card className="h-full p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-400 dark:ring-indigo-900/60">
                <HardDrive size={19} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-stone-900 dark:text-stone-100">Video storage</p>
                  <Badge tone="indigo">{stats?.storage_plan || "FREE"} PLAN</Badge>
                </div>
                <p className="mt-1 text-[22px] font-semibold tracking-tight text-stone-900 dark:text-stone-100">
                  <span className="tnum"><CountUp value={storageMb} start={start} /></span> MB{" "}
                  <span className="text-sm font-medium text-stone-400">of {(limitGb / 1024).toFixed(2)} TB</span>
                </p>
              </div>
            </div>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-stone-800">
              <div className="h-2 rounded-full bg-gradient-to-r from-indigo-500 to-sky-500 transition-[width] duration-700 ease-out" style={{ width: barsIn ? `${Math.max(storagePct, 1)}%` : "0%" }} />
            </div>
            <p className="mt-1.5 text-xs text-stone-500 dark:text-stone-400">{storagePct.toFixed(1)}% used</p>
            <div className="mt-4 flex gap-2">
              <Link href="/dashboard/settings"><Button variant="secondary">Storage Plan</Button></Link>
              <Button onClick={() => openPayModal("storage")}>Buy Storage</Button>
            </div>
          </Card>
        </Reveal>

        <Reveal delay={100} className="h-full">
          <Card className="h-full p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-400 dark:ring-emerald-900/60">
                <ShieldCheck size={19} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-stone-900 dark:text-stone-100">Payment gateway</p>
                  {gwStatus ? (
                    <Badge tone={cashfreeConfigured ? "green" : "amber"}>
                      {cashfreeConfigured ? `CONFIGURED${cashfreeEnv ? ` — ${cashfreeEnv}` : ""}` : "NOT CONFIGURED"}
                    </Badge>
                  ) : (
                    <Badge tone="slate">STATUS UNAVAILABLE</Badge>
                  )}
                </div>
                <p className="mt-1 text-[22px] font-semibold tracking-tight text-stone-900 dark:text-stone-100">Cashfree</p>
              </div>
            </div>
            <p className="mt-3 text-[13px] text-stone-500 dark:text-stone-400">
              {gwStatus
                ? cashfreeConfigured
                  ? `Cashfree is configured${cashfreeEnv ? ` (${cashfreeEnv})` : ""}. Student payments go through Cashfree.`
                  : "Not configured yet. Add your Cashfree keys in the hosting dashboard to activate payments."
                : "Live gateway status is unavailable right now — the backend integration-status endpoint did not respond."}
            </p>
            {gw?.merchant_id && <p className="mt-1 text-[13px] text-stone-500 dark:text-stone-400">Merchant ID: {gw.merchant_id}</p>}
            <div className="mt-4 flex items-center justify-between gap-2">
              <Link href="/dashboard/integrations"><Button variant="secondary">View Integrations</Button></Link>
              <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <ShieldCheck size={14} className="shrink-0" aria-hidden /> Secure API channel
              </span>
            </div>
          </Card>
        </Reveal>
      </div>
      )}

      <Modal open={payModal !== null} title={payModal === "wallet" ? "Wallet Top-up" : "Buy Storage"} onClose={() => setPayModal(null)}>
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {payModal === "wallet"
              ? "Top up your institute wallet. You will be taken to Cashfree to complete the payment."
              : "Buy additional video storage. You will be taken to Cashfree to complete the payment."}
          </p>
          {!payOrder ? (
            <>
              <Field label="Amount (Rs.)" required>
                <Input type="number" min={1} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
              </Field>
              <ErrorBox message={payError} />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setPayModal(null)}>Cancel</Button>
                <Button onClick={createPaymentOrder} disabled={payBusy}>{payBusy ? "Creating order..." : "Create Payment Order"}</Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm">
                Order created: <span className="font-mono text-xs">{String(payOrder.cashfree_order_id || payOrder.order_id || "—")}</span>
                {" • "}Amount: <span className="font-semibold">{formatINR(payOrder.amount_rupees ?? (payOrder.amount ? payOrder.amount / 100 : Number(payAmount)))}</span>
              </p>
              {payOrder.payment_link ? (
                <p className="text-sm">
                  <a href={payOrder.payment_link} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline dark:text-brand-300">
                    Open Cashfree payment page (new tab) →
                  </a>
                </p>
              ) : (
                <p className="text-sm text-slate-500">No payment link was returned for this order.</p>
              )}
              <ErrorBox message={payError} />
              {verifyResult && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300">
                  {verifyResult}
                </div>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setPayModal(null)}>Close</Button>
                <Button onClick={verifyPayment} disabled={verifyBusy}>{verifyBusy ? "Verifying..." : "Verify payment"}</Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
