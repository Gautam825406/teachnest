"use client";
import { CreditCard, Receipt } from "lucide-react";
import { formatPrice } from "@/lib/site";
import { BrandLink, Empty, ErrorNote, PageTitle, Panel, Spinner, StatusPill, fmtDate, usePortal, useStudentData, type Paged } from "@/components/site/portal";

interface Order { id: number; status: string; transaction_id: string; amount: number; items: string[]; created_at: string }

function status(s: string) {
  const v = s.toUpperCase();
  if (v === "SUCCESS" || v === "PAID") return <StatusPill tone="good">Paid</StatusPill>;
  if (v === "PENDING" || v === "ACTIVE") return <StatusPill tone="warn">Pending</StatusPill>;
  return <StatusPill tone="bad">{v === "REFUNDED" ? "Refunded" : "Failed"}</StatusPill>;
}

export default function PurchasesPage() {
  const { base } = usePortal();
  const { data, error } = useStudentData<Paged<Order>>("/my-orders?per_page=100");
  if (error) return <ErrorNote message={error} />;
  if (!data) return <Spinner />;
  const spent = data.items.filter((o) => o.status.toUpperCase() === "SUCCESS").reduce((n, o) => n + (o.amount || 0), 0);

  return (
    <div className="space-y-6">
      <PageTitle title="Purchases" subtitle="Your orders and payment history." icon={CreditCard} />
      {data.items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white">
          <Empty icon={Receipt} title="No purchases yet" text="Courses you buy or enrol in will be listed here." action={<BrandLink href={`${base}/courses`}>Browse courses</BrandLink>} />
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-4 sm:max-w-md">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><dt className="text-sm text-slate-500">Orders</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{data.items.length}</dd></div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><dt className="text-sm text-slate-500">Total paid</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{formatPrice(spent)}</dd></div>
          </dl>
          <Panel title="Order history" icon={Receipt} bodyClass="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 font-semibold">Item</th>
                  <th className="px-5 py-3 font-semibold">Date</th>
                  <th className="px-5 py-3 font-semibold">Reference</th>
                  <th className="px-5 py-3 text-right font-semibold">Amount</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((o) => (
                  <tr key={o.id} className="border-b border-slate-50 last:border-0">
                    <td className="px-5 py-3 font-medium">{o.items.join(", ") || "Order"}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-slate-500">{fmtDate(o.created_at)}</td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-500">{o.transaction_id || `#${o.id}`}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-semibold tabular-nums">{formatPrice(o.amount)}</td>
                    <td className="px-5 py-3">{status(o.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </>
      )}
    </div>
  );
}
