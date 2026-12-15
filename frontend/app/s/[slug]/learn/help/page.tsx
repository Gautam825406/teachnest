"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, LifeBuoy, Loader2, Mail, MapPin, MessageCircle, Phone, Send } from "lucide-react";
import { studentFetch } from "@/lib/site";
import { BrandButton, ErrorNote, PageTitle, Panel, inputCls, usePortal } from "@/components/site/portal";

function HelpInner() {
  const { site, student } = usePortal();
  const about = useSearchParams().get("about");
  const [message, setMessage] = useState(about ? `I'd like access to ${about}.` : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const c = site.contact || {};
  const faqs = site.sections.filter((s) => s.type === "faq" && s.visible).flatMap((s) => s.items || []).filter((i) => i.q);
  const wa = (c.whatsapp || "").replace(/\D/g, "");

  async function send() {
    if (message.trim().length < 5) { setErr("Please write your message."); return; }
    setBusy(true); setErr(null);
    try {
      await studentFetch("/enquiries", { method: "POST", body: JSON.stringify({ message: message.trim(), name: student.name }) });
      setSent(true); setMessage("");
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not send your message."); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <PageTitle title="Help & support" subtitle={`Questions about fees, courses or your account? ${site.institute.name} is here to help.`} icon={LifeBuoy} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Send a message" icon={Send} bodyClass="p-5">
          {sent ? (
            <div className="rounded-xl bg-emerald-50 p-5 text-emerald-900">
              <p className="font-semibold">Message sent!</p>
              <p className="mt-1 text-sm">The institute will contact you on your registered mobile number.</p>
              <button type="button" onClick={() => setSent(false)} className="mt-3 text-sm font-semibold underline">Send another message</button>
            </div>
          ) : (
            <>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">How can we help?</span>
                <textarea rows={6} className={inputCls} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Type your question…" maxLength={2000} />
              </label>
              <p className="mt-2 text-xs text-slate-500">We&apos;ll reply to {student.name} on your registered mobile number.</p>
              {err && <div className="mt-3"><ErrorNote message={err} /></div>}
              <BrandButton type="button" className="mt-4" onClick={send} disabled={busy}>
                {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Send size={15} aria-hidden />} Send message
              </BrandButton>
            </>
          )}
        </Panel>

        <Panel title="Contact the institute" icon={Phone} bodyClass="p-2">
          <ul>
            {c.phone && <li><a href={`tel:${c.phone}`} className="flex items-center gap-3 rounded-xl p-3 hover:bg-slate-50"><Phone size={18} style={{ color: "var(--site)" }} aria-hidden /><span className="text-sm font-medium">{c.phone}</span></a></li>}
            {wa && <li><a href={`https://wa.me/${wa.length === 10 ? "91" + wa : wa}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl p-3 hover:bg-slate-50"><MessageCircle size={18} className="text-emerald-600" aria-hidden /><span className="text-sm font-medium">Chat on WhatsApp</span></a></li>}
            {c.email && <li><a href={`mailto:${c.email}`} className="flex items-center gap-3 rounded-xl p-3 hover:bg-slate-50"><Mail size={18} style={{ color: "var(--site)" }} aria-hidden /><span className="truncate text-sm font-medium">{c.email}</span></a></li>}
            {c.address && <li className="flex items-start gap-3 p-3"><MapPin size={18} className="mt-0.5 shrink-0" style={{ color: "var(--site)" }} aria-hidden /><span className="text-sm text-slate-600">{c.address}</span></li>}
            {!c.phone && !wa && !c.email && !c.address && <li className="p-3 text-sm text-slate-500">Use the form to reach the institute.</li>}
          </ul>
        </Panel>
      </div>

      {faqs.length > 0 && (
        <Panel title="Frequently asked questions" icon={LifeBuoy} bodyClass="divide-y divide-slate-100">
          {faqs.map((f, i) => (
            <details key={i} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium text-slate-900">
                {f.q}
                <ChevronDown size={18} className="shrink-0 text-slate-400 transition group-open:rotate-180" aria-hidden />
              </summary>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{f.a}</p>
            </details>
          ))}
        </Panel>
      )}
    </div>
  );
}

export default function HelpPage() {
  return <Suspense fallback={null}><HelpInner /></Suspense>;
}
