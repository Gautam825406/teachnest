"use client";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { Empty, ErrorNote, PageTitle, Spinner, fmtDate, usePortal, useStudentData, type Paged } from "@/components/site/portal";

interface Notice { id: number; title: string; body: string; created_at: string }

export default function NotificationsPage() {
  const { site } = usePortal();
  const { data, error } = useStudentData<Paged<Notice>>("/notifications?per_page=50");
  const [seenBefore, setSeenBefore] = useState<number | null>(null);

  // Remember what was new on arrival, then mark everything as seen.
  useEffect(() => {
    if (!data) return;
    const key = `tn_seen_notif_${site.institute.org_code}`;
    setSeenBefore(Number(localStorage.getItem(key) || 0));
    const max = Math.max(0, ...data.items.map((n) => n.id));
    localStorage.setItem(key, String(max));
  }, [data, site.institute.org_code]);

  if (error) return <ErrorNote message={error} />;
  if (!data) return <Spinner />;
  return (
    <div>
      <PageTitle title="Notifications" subtitle="Announcements from your institute." icon={Bell} />
      {data.items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white"><Empty icon={Bell} title="You're all caught up" text="New announcements will appear here." /></div>
      ) : (
        <ul className="space-y-3">
          {data.items.map((n) => {
            const isNew = seenBefore !== null && n.id > seenBefore;
            return (
              <li key={n.id} className={`flex gap-4 rounded-2xl border bg-white p-5 shadow-sm ${isNew ? "border-[color-mix(in_srgb,var(--site)_40%,white)]" : "border-slate-200"}`}>
                <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: "color-mix(in srgb, var(--site) 12%, white)", color: "var(--site)" }}>
                  <Bell size={19} aria-hidden />
                  {isNew && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-red-500 ring-2 ring-white" aria-hidden />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">{n.title}</h2>
                    {isNew && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700">New</span>}
                  </div>
                  {n.body && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{n.body}</p>}
                  <p className="mt-2 text-xs text-slate-400">{fmtDate(n.created_at, true)}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
