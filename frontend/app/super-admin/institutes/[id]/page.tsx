"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ApiError, formatDate, platformApi, type PlatformInstitute, type PlatformPlan } from "@/lib/api";
import { Badge, BannerHeader, Button, Card, ErrorBox, Field, Input, Loading, Select } from "@/components/ui";

export default function SuperAdminInstituteDetailPage() {
  const params = useParams();
  const id = String(params.id || "");
  const [inst, setInst] = useState<PlatformInstitute | null>(null);
  const [plans, setPlans] = useState<PlatformPlan[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [planId, setPlanId] = useState("");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [subStatus, setSubStatus] = useState("active");

  // Payment gateway form (only the platform Super Admin can change keys).
  const [cfAppId, setCfAppId] = useState("");
  const [cfSecret, setCfSecret] = useState("");
  const [cfEnv, setCfEnv] = useState<"sandbox" | "prod">("sandbox");
  const [cfTest, setCfTest] = useState<{ ok: boolean; message: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await platformApi.institutes.get(id);
      setInst(data);
      if (data.subscription?.plan_id) setPlanId(String(data.subscription.plan_id));
      if (data.subscription?.billing_cycle === "yearly" || data.subscription?.billing_cycle === "monthly") {
        setBillingCycle(data.subscription.billing_cycle);
      }
      if (data.subscription?.status) setSubStatus(data.subscription.status);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not load this institute.");
    }
    try {
      const res = await platformApi.plans.list();
      setPlans(Array.isArray(res) ? res : res.plans || []);
    } catch {
      setPlans([]);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleSuspend() {
    if (!inst) return;
    const next = !inst.suspended;
    setBusy("suspend");
    setError(null);
    setNotice(null);
    try {
      await platformApi.institutes.setStatus(inst.id, next);
      setInst({ ...inst, suspended: next });
      setNotice(next ? "Institute suspended." : "Institute activated.");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not update institute status.");
    } finally {
      setBusy(null);
    }
  }

  async function assignSubscription(e: React.FormEvent) {
    e.preventDefault();
    if (!planId) {
      setError("Choose a plan first.");
      return;
    }
    setBusy("subscription");
    setError(null);
    setNotice(null);
    try {
      const sub = await platformApi.institutes.assignSubscription(id, {
        plan_id: Number(planId),
        billing_cycle: billingCycle,
        status: subStatus,
      });
      setInst((prev) => (prev ? { ...prev, subscription: sub } : prev));
      setNotice(`Subscription assigned — ${sub.plan_name || "plan"} (${sub.billing_cycle}, ${sub.status}).`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not assign the subscription.");
    } finally {
      setBusy(null);
    }
  }

  async function saveCashfree(e: React.FormEvent) {
    e.preventDefault();
    setBusy("cf-save");
    setError(null);
    setNotice(null);
    setCfTest(null);
    try {
      const status = await platformApi.institutes.cashfree.save(id, { app_id: cfAppId.trim(), secret: cfSecret.trim(), environment: cfEnv });
      setInst((prev) => (prev ? { ...prev, cashfree: status } : prev));
      setCfAppId("");
      setCfSecret("");
      setNotice(`Cashfree keys saved for ${inst?.name || "this institute"} (${status.environment}). Use "Test connection" to check them.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save the Cashfree keys.");
    } finally {
      setBusy(null);
    }
  }

  async function testCashfree() {
    setBusy("cf-test");
    setError(null);
    setCfTest(null);
    try {
      setCfTest(await platformApi.institutes.cashfree.test(id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not test the Cashfree keys.");
    } finally {
      setBusy(null);
    }
  }

  async function removeCashfree() {
    if (!window.confirm(`Remove the Cashfree keys for ${inst?.name || "this institute"}? Students will not be able to pay until new keys are saved.`)) return;
    setBusy("cf-remove");
    setError(null);
    setNotice(null);
    setCfTest(null);
    try {
      const status = await platformApi.institutes.cashfree.remove(id);
      setInst((prev) => (prev ? { ...prev, cashfree: status } : prev));
      setNotice("Cashfree keys removed.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not remove the Cashfree keys.");
    } finally {
      setBusy(null);
    }
  }

  if (loading) return <Loading label="Loading institute..." />;

  return (
    <div>
      <BannerHeader
        title={inst ? inst.name : "Institute"}
        subtitle={inst ? `Org code ${inst.org_code} · Joined ${formatDate(inst.created_at)}` : undefined}
        actions={
          <div className="flex gap-2">
            <Link href="/super-admin/institutes">
              <Button variant="secondary">Back to institutes</Button>
            </Link>
            {inst && (
              <Button variant={inst.suspended ? "primary" : "danger"} onClick={toggleSuspend} disabled={busy === "suspend"}>
                {busy === "suspend" ? "Updating..." : inst.suspended ? "Activate institute" : "Suspend institute"}
              </Button>
            )}
          </div>
        }
      />
      <ErrorBox message={error} />
      {notice && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {!inst ? (
        <p className="text-sm text-stone-500">Institute not found.</p>
      ) : (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">Overview</h2>
              {inst.suspended ? <Badge tone="red">Suspended</Badge> : <Badge tone="green">Active</Badge>}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Users", value: String(inst.counts?.users ?? 0) },
                { label: "Students", value: String(inst.counts?.students ?? 0) },
                { label: "Courses", value: String(inst.counts?.courses ?? 0) },
                { label: "Orders", value: String(inst.counts?.orders ?? 0) },
              ].map((s) => (
                <div key={s.label} className="rounded-[10px] border border-stone-200 p-4 dark:border-stone-800">
                  <p className="text-[13px] text-stone-500 dark:text-stone-400">{s.label}</p>
                  <p className="mt-1 text-xl font-semibold">{s.value}</p>
                </div>
              ))}
            </div>
            {inst.admins && inst.admins.length > 0 && (
              <div className="mt-4">
                <p className="text-[13px] font-medium text-stone-500 dark:text-stone-400">Users &amp; roles</p>
                <ul className="mt-1 space-y-1 text-sm">
                  {inst.admins.map((a) => (
                    <li key={String(a.id ?? a.username)}>
                      <span className="font-medium">{a.username}</span>
                      {a.email ? <span className="text-stone-500"> · {a.email}</span> : null}
                      {a.role ? <span className="text-stone-500"> · {a.role}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-base font-semibold">Subscription</h2>
            {inst.subscription ? (
              <p className="mt-2 text-sm text-stone-600 dark:text-stone-300">
                Current: <span className="font-medium text-stone-900 dark:text-stone-100">{inst.subscription.plan_name || "—"}</span>
                {" · "}{inst.subscription.billing_cycle} · {inst.subscription.status}
                {inst.subscription.ends_at ? ` · ends ${formatDate(inst.subscription.ends_at)}` : ""}
              </p>
            ) : (
              <p className="mt-2 text-sm text-stone-500">No subscription assigned yet.</p>
            )}
            <form onSubmit={assignSubscription} className="mt-4 grid gap-4 sm:grid-cols-3">
              <Field label="Plan" required>
                <Select value={planId} onChange={(e) => setPlanId(e.target.value)} required>
                  <option value="">Choose a plan</option>
                  {plans.filter((p) => p.active !== false).map((p) => (
                    <option key={String(p.id)} value={String(p.id)}>{p.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Billing cycle" required>
                <Select value={billingCycle} onChange={(e) => setBillingCycle(e.target.value as "monthly" | "yearly")} required>
                  <option value="monthly">Monthly (30 days)</option>
                  <option value="yearly">Yearly (365 days)</option>
                </Select>
              </Field>
              <Field label="Status" required>
                <Select value={subStatus} onChange={(e) => setSubStatus(e.target.value)} required>
                  <option value="active">Active</option>
                  <option value="trial">Trial</option>
                  <option value="past_due">Past due</option>
                  <option value="cancelled">Cancelled</option>
                </Select>
              </Field>
              <div className="sm:col-span-3">
                <Button type="submit" disabled={busy === "subscription" || plans.length === 0}>
                  {busy === "subscription" ? "Assigning..." : "Assign subscription"}
                </Button>
                {plans.length === 0 && <p className="mt-2 text-xs text-stone-500">No plans available — create one on the Plans page first.</p>}
              </div>
            </form>
          </Card>

          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Payment gateway (Cashfree)</h2>
              {inst.cashfree?.configured ? <Badge tone="green">Configured</Badge> : <Badge tone="amber">Not configured</Badge>}
            </div>
            <p className="mt-1 text-[13px] text-stone-500 dark:text-stone-400">
              Only the platform Super Admin can set or change these keys. The institute sees a read-only status. Saved keys are encrypted and never shown again; only a masked App ID is displayed.
            </p>
            {inst.cashfree && (
              <div className="mt-3 grid gap-2 rounded-lg border border-stone-200 p-3 text-sm sm:grid-cols-3 dark:border-stone-800">
                <p className="text-stone-600 dark:text-stone-300">Environment: <span className="font-medium">{inst.cashfree.environment || "—"}</span></p>
                <p className="text-stone-600 dark:text-stone-300">
                  Source:{" "}
                  <span className="font-medium">
                    {inst.cashfree.source === "db" ? "Saved for this institute" : inst.cashfree.source === "env" ? "Platform default (server env)" : "None"}
                  </span>
                </p>
                <p className="text-stone-600 dark:text-stone-300">
                  App ID: <span className="font-mono">{inst.cashfree.masked_app_id || inst.cashfree.masked || "—"}</span>
                </p>
              </div>
            )}
            <form onSubmit={saveCashfree} className="mt-4 grid gap-4 sm:grid-cols-3" autoComplete="off">
              <Field label="App ID" required>
                <Input value={cfAppId} onChange={(e) => setCfAppId(e.target.value)} placeholder={inst.cashfree?.configured ? "Enter a new App ID to replace" : "Cashfree App ID"} required minLength={5} autoComplete="off" />
              </Field>
              <Field label="Secret key" required>
                <Input type="password" value={cfSecret} onChange={(e) => setCfSecret(e.target.value)} placeholder="Cashfree secret key" required minLength={5} autoComplete="new-password" />
              </Field>
              <Field label="Environment" required>
                <Select value={cfEnv} onChange={(e) => setCfEnv(e.target.value as "sandbox" | "prod")}>
                  <option value="sandbox">Sandbox (testing)</option>
                  <option value="prod">Production (live payments)</option>
                </Select>
              </Field>
              <div className="flex flex-wrap items-center gap-2 sm:col-span-3">
                <Button type="submit" disabled={busy === "cf-save"}>
                  {busy === "cf-save" ? "Saving..." : inst.cashfree?.source === "db" ? "Replace keys" : "Save keys"}
                </Button>
                <Button type="button" variant="secondary" onClick={testCashfree} disabled={busy === "cf-test" || !inst.cashfree?.configured}>
                  {busy === "cf-test" ? "Testing..." : "Test connection"}
                </Button>
                {inst.cashfree?.source === "db" && (
                  <Button type="button" variant="danger" onClick={removeCashfree} disabled={busy === "cf-remove"}>
                    {busy === "cf-remove" ? "Removing..." : "Remove keys"}
                  </Button>
                )}
              </div>
            </form>
            {cfTest && (
              <div
                className={`mt-3 rounded-lg border px-4 py-3 text-sm ${cfTest.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300" : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"}`}
                role="status"
              >
                {cfTest.message}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
