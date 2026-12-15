"use client";
import { useLightTheme } from "@/components/site/useLightTheme";
import { Suspense, useEffect, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, BookOpen, CheckCircle2, ClipboardCheck, KeyRound, Loader2, MonitorPlay, Smartphone, UserPlus } from "lucide-react";
import { resolveFileUrl } from "@/lib/api";
import { fetchPublicSite, getStudent, initials, saveStudent, studentAuth, type PublicSite, type StudentAuthResponse } from "@/lib/site";

type Mode = "login" | "otp" | "register";

const MODES: { key: Mode; label: string; icon: typeof KeyRound }[] = [
  { key: "login", label: "Password", icon: KeyRound },
  { key: "otp", label: "OTP", icon: Smartphone },
  { key: "register", label: "Sign up", icon: UserPlus },
];

const field =
  "h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 lg:h-11 lg:rounded-lg lg:text-[15px] outline-none transition placeholder:text-slate-400 focus:border-[var(--site)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--site)_25%,transparent)]";

function LoginInner() {
  const { slug } = useParams<{ slug: string }>();
  const params = useSearchParams();
  const router = useRouter();
  useLightTheme();
  const [site, setSite] = useState<PublicSite | null | undefined>(undefined);
  const [mode, setMode] = useState<Mode>(params.get("mode") === "register" ? "register" : "login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState<string | null>(null);
  const [needName, setNeedName] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only allow same-site relative "next" targets under this institute.
  const next = params.get("next");
  const target = `/s/${slug}${next && next.startsWith("/") && !next.startsWith("//") ? next : "/learn"}`;

  useEffect(() => {
    fetchPublicSite(slug).then((s) => {
      setSite(s);
      // Already signed in to this institute: skip the form.
      if (s && getStudent(s.institute.org_code)) router.replace(target);
    }).catch(() => setSite(null));
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const org = site?.institute.org_code ?? "";
  const phoneOk = /^\d{10}$/.test(phone);

  function done(res: StudentAuthResponse) {
    saveStudent(res.access_token, res.student);
    router.push(target);
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!phoneOk) { setError("Enter your 10-digit mobile number."); return; }
    if (mode === "login") return run(async () => done(await studentAuth.login(org, phone, password)));
    if (mode === "register") {
      if (name.trim().length < 2) { setError("Enter your full name."); return; }
      if (password.length < 6) { setError("Choose a password of at least 6 characters."); return; }
      return run(async () => done(await studentAuth.register(org, name.trim(), phone, password)));
    }
    // OTP: first request a code, then verify it.
    if (!otpSent) return run(async () => { const r = await studentAuth.requestOtp(org, phone); setOtpSent(r.message); });
    return run(async () => {
      try {
        done(await studentAuth.verifyOtp(org, phone, otp.trim(), name.trim() || undefined));
      } catch (e) {
        // New mobile number: the API needs a name to create the account.
        if (e instanceof Error && /name is required/i.test(e.message)) { setNeedName(true); throw new Error("New here? Enter your name to create your account."); }
        throw e;
      }
    });
  }

  if (site === undefined) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-50"><Loader2 className="animate-spin text-slate-400" aria-label="Loading" /></div>;
  }
  if (site === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center">
        <h1 className="text-xl font-semibold text-slate-900">Institute not found</h1>
        <p className="text-sm text-slate-500">Check the link you were given, or contact your institute.</p>
      </div>
    );
  }

  const color = site.theme.primary_color;
  const logo = resolveFileUrl(site.theme.logo_url);
  const title = mode === "register" ? "Create your student account" : "Welcome back";

  return (
    <div style={{ "--site": color } as CSSProperties} className="grid min-h-screen bg-white text-slate-900 antialiased lg:grid-cols-2">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col" style={{ background: "linear-gradient(140deg, color-mix(in srgb, var(--site) 92%, black), var(--site) 50%, color-mix(in srgb, var(--site) 60%, #6366f1))" }}>
        <div aria-hidden className="hero-grid absolute inset-0 opacity-60" />
        <Link href={`/s/${site.slug}`} className="relative flex items-center gap-3">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="h-10 w-10 rounded-lg bg-white object-contain p-1" />
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/15 font-bold ring-1 ring-inset ring-white/30">{initials(site.institute.name)}</span>
          )}
          <span className="text-lg font-bold">{site.institute.name}</span>
        </Link>
        <div className="relative my-auto max-w-md">
          <h2 className="text-3xl font-bold leading-tight">Everything you need to learn, in one place.</h2>
          <ul className="mt-8 space-y-4 text-white/85">
            {[
              { icon: MonitorPlay, text: "Watch video lectures any time" },
              { icon: ClipboardCheck, text: "Take tests and track your scores" },
              { icon: BookOpen, text: "Notes, previous papers and e-books" },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10"><Icon size={18} aria-hidden /></span>{text}</li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/60">Powered by TeachNest</p>
      </aside>

      {/* Form */}
      <main className="flex flex-col px-6 pb-8 pt-[calc(1.5rem+env(safe-area-inset-top))] sm:px-12 lg:py-8">
        <Link href={`/s/${site.slug}`} className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900">
          <ArrowLeft size={16} aria-hidden /> Back to {site.institute.name}
        </Link>
        <div className="mx-auto my-auto w-full max-w-sm py-8 lg:py-10">
          {/* Phone: app-style brand header */}
          <div className="mb-8 flex flex-col items-center text-center lg:hidden">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="h-20 w-20 rounded-3xl object-contain shadow-lg" />
            ) : (
              <span className="flex h-20 w-20 items-center justify-center rounded-3xl text-2xl font-bold text-white shadow-lg" style={{ background: "linear-gradient(140deg, var(--site), color-mix(in srgb, var(--site) 70%, #8b5cf6))" }}>
                {initials(site.institute.name)}
              </span>
            )}
            <p className="mt-3 text-lg font-bold">{site.institute.name}</p>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Student app</p>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {mode === "register" ? `Join ${site.institute.name} — it takes less than a minute.` : `Log in to continue learning with ${site.institute.name}.`}
          </p>

          <div className="mt-6 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="How do you want to sign in?">
            {MODES.map((m) => {
              const Icon = m.icon;
              const active = mode === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => { setMode(m.key); setError(null); setOtpSent(null); setNeedName(false); setOtp(""); }}
                  className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold transition ${active ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                >
                  <Icon size={14} aria-hidden /> {m.label}
                </button>
              );
            })}
          </div>

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            {(mode === "register" || needName) && (
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">Full name</span>
                <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya Sharma" autoComplete="name" />
              </label>
            )}
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-700">Mobile number</span>
              <div className="flex">
                <span className="inline-flex items-center rounded-l-xl border border-r-0 border-slate-300 bg-slate-50 px-3 text-base text-slate-500 lg:rounded-l-lg lg:text-[15px]">+91</span>
                <input
                  className={`${field} rounded-l-none`}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="10-digit mobile number"
                  disabled={mode === "otp" && !!otpSent}
                />
              </div>
            </label>
            {(mode === "login" || mode === "register") && (
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">Password</span>
                <input className={field} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={mode === "register" ? "At least 6 characters" : "Your password"} autoComplete={mode === "register" ? "new-password" : "current-password"} />
              </label>
            )}
            {mode === "otp" && otpSent && (
              <>
                <p className="flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-[13px] text-emerald-800"><CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden />{otpSent}</p>
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">One-time code</span>
                  <input className={`${field} tracking-[0.4em]`} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" />
                </label>
              </>
            )}

            {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700" role="alert">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-semibold text-white shadow-sm transition hover:opacity-90 active:scale-[0.98] disabled:opacity-60 lg:h-11 lg:rounded-lg lg:text-[15px]"
              style={{ background: "var(--site)" }}
            >
              {busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
              {mode === "login" ? "Log in" : mode === "register" ? "Create account" : otpSent ? "Verify and continue" : "Send code"}
            </button>
            {mode === "otp" && otpSent && (
              <button type="button" className="w-full text-center text-[13px] font-medium text-slate-500 hover:text-slate-800" onClick={() => { setOtpSent(null); setOtp(""); setNeedName(false); }}>
                Use a different number
              </button>
            )}
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            {mode === "register" ? (
              <>Already have an account? <button type="button" className="font-semibold" style={{ color: "var(--site)" }} onClick={() => { setMode("login"); setError(null); }}>Log in</button></>
            ) : (
              <>New to {site.institute.name}? <button type="button" className="font-semibold" style={{ color: "var(--site)" }} onClick={() => { setMode("register"); setError(null); }}>Create an account</button></>
            )}
          </p>
        </div>
      </main>
    </div>
  );
}

export default function StudentLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <LoginInner />
    </Suspense>
  );
}
