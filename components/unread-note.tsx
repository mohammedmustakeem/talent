"use client";

// Two ready boxes for the Evidence review page. See INTEGRATION.md.
import { useState } from "react";
import { aiApi } from "@/lib/api-ai";
import type { EvidenceResponse, Level, ManualEvidence, Quality } from "@/lib/types";

const box = "rounded-xl border bg-white p-5 shadow-xs";
const field = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20";
const yesNo = { yes: true, no: false, unknown: null } as const;

/** What the author answered to the optional questions. */
export function AnswersBox({ answers }: { answers?: EvidenceResponse["answers"] }) {
  if (!answers?.length) return null;
  return (
    <section className={`${box} border-slate-200`}>
      <h2 className="text-base font-semibold text-slate-900">Answers from the author</h2>
      <dl className="mt-3 space-y-3 text-sm">
        {answers.map((a, i) => <div key={i}><dt className="text-slate-500">{a.question}</dt><dd className="font-medium text-slate-900">{a.answer}</dd></div>)}
      </dl>
    </section>
  );
}

/** Shown when the AI could not read a note. A manager or HR records the evidence, or says there is none. */
export function UnreadNoteForm({ conversationId, noteDate, competencies, onSaved }: { conversationId: string; noteDate: string; competencies: { id: string; title: string }[]; onSaved: (r: EvidenceResponse) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(items: ManualEvidence[]) {
    setBusy(true); setError(null);
    try { onSaved(await aiApi.addManualEvidence(conversationId, items)) }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save.") }
    finally { setBusy(false) }
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), v = (k: string) => String(f.get(k) ?? "");
    void send([{ excerpt: v("excerpt"), event_date: v("event_date"), action: v("action"), outcome: v("outcome") || null, competency_id: v("competency_id"), direction: v("direction") as ManualEvidence["direction"], observed_level: (v("observed_level") || null) as Level | null,
      had_authority: yesNo[v("had_authority") as keyof typeof yesNo], had_opportunity: yesNo[v("had_opportunity") as keyof typeof yesNo], quality: v("quality") as Quality }]);
  }
  const choice = (name: string, label: string) => (
    <label className="text-sm text-slate-700">{label}<select name={name} defaultValue="unknown" className={field}><option value="unknown">Not known</option><option value="yes">Yes</option><option value="no">No</option></select></label>
  );

  return (
    <section className={`${box} border-amber-200`}>
      <h2 className="text-base font-semibold text-slate-900">The AI could not read this note</h2>
      <p className="mt-1 text-sm text-slate-600">Read the note yourself and record what happened. Until then, no final answer is shown for this person.</p>
      <form onSubmit={submit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="text-sm text-slate-700 sm:col-span-2">Sentence, copied exactly from the note<textarea name="excerpt" rows={2} required className={field} /></label>
        <label className="text-sm text-slate-700 sm:col-span-2">What the person did<input name="action" required className={field} /></label>
        <label className="text-sm text-slate-700 sm:col-span-2">Result (optional)<input name="outcome" className={field} /></label>
        <label className="text-sm text-slate-700">Date<input name="event_date" type="date" max={noteDate} defaultValue={noteDate} required className={field} /></label>
        <label className="text-sm text-slate-700">Competency<select name="competency_id" required defaultValue="" className={field}><option value="" disabled>Choose</option>{competencies.map(c => <option key={c.id} value={c.id}>{c.id} {c.title}</option>)}</select></label>
        <label className="text-sm text-slate-700">This evidence<select name="direction" required defaultValue="" className={field}><option value="" disabled>Choose</option><option value="supporting">Supports</option><option value="contrary">Goes against</option></select></label>
        <label className="text-sm text-slate-700">Level shown<select name="observed_level" defaultValue="" className={field}><option value="">Not clear</option>{["L1", "L2", "L3", "L4"].map(l => <option key={l}>{l}</option>)}</select></label>
        {choice("had_authority", "Was allowed to decide?")}
        {choice("had_opportunity", "Had a fair chance?")}
        <label className="text-sm text-slate-700">Evidence quality<select name="quality" defaultValue="limited" className={field}>{["insufficient", "limited", "moderate", "strong"].map(q => <option key={q}>{q}</option>)}</select></label>
        {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button type="submit" disabled={busy} className="rounded-lg bg-[#0B4FCD] px-4 py-2 text-sm font-medium text-white hover:bg-[#0941AA] disabled:opacity-50">{busy ? "Saving..." : "Save evidence"}</button>
          <button type="button" disabled={busy} onClick={() => void send([])} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Read, nothing to record</button>
        </div>
      </form>
    </section>
  );
}
