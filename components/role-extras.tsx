"use client";

// Small parts of the readiness page: sharing with a preview (HC-01), facts kept apart from the answer (NR-07), and a new check with the current knowledge (FR-12).
import { useState } from "react";
import { aiApi } from "@/lib/api-ai";
import type { Interest, Profile, User } from "@/lib/types";

const LABEL = { interested: "Interested", not_now: "Not now", undecided: "Undecided" } as const;
const btn = "rounded-lg px-3 py-1.5 text-sm font-medium disabled:opacity-50";

/** Nothing is shared until the person has seen what the others will see and confirms it. */
export function ShareInterest({ profile, busy, onShare }: { profile: Profile; busy: boolean; onShare: (interest: Interest, shared: boolean) => Promise<void> }) {
  const [preview, setPreview] = useState(false);
  const interest = profile.employee_interest;
  if (!interest) return <p className="text-sm text-slate-500">Your choice stays private until you share it.</p>;
  if (profile.interest_shared) return (
    <p className="text-sm text-slate-600">Shared with your manager and HR. <button type="button" disabled={busy} onClick={() => void onShare(interest, false)} className="font-medium text-[#0B4FCD] underline">Stop sharing</button></p>
  );
  if (!preview) return (
    <p className="text-sm text-slate-600">Private. Only you can see this. <button type="button" disabled={busy} onClick={() => setPreview(true)} className="font-medium text-[#0B4FCD] underline">Share with my manager and HR</button></p>
  );
  return (
    <div className="w-full rounded-lg border border-blue-200 bg-blue-50/70 p-4 text-sm text-slate-700">
      <p className="font-medium text-slate-900">Your manager and HR will see only this:</p>
      <p className="mt-2 rounded-md border border-slate-200 bg-white px-3 py-2">{profile.employee.name}, {profile.target_role.title}: {LABEL[interest]}</p>
      <p className="mt-2">They will not see which other roles you looked at.</p>
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={busy} onClick={() => void onShare(interest, true).then(() => setPreview(false))} className={`${btn} bg-[#0B4FCD] text-white`}>Share this</button>
        <button type="button" disabled={busy} onClick={() => setPreview(false)} className={`${btn} border border-slate-200 bg-white text-slate-700`}>Keep private</button>
      </div>
    </div>
  );
}

/** Interest, availability, vacancy and nomination never change the answer, so they are listed apart from it. */
export function SeparateFacts({ profile, user }: { profile: Profile; user: User }) {
  const own = user.employee_id === profile.employee.id, i = profile.employee_interest;
  const facts: [string, string][] = [["Interest in this role", i ? LABEL[i] : own ? "Not chosen yet" : "Not shared"], ["Availability", "Not recorded"], ["Vacancy", "Not recorded"]];
  if (!own) facts.push(["Panel nomination", "Not recorded"]);
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 text-sm shadow-xs sm:p-6">
      <h2 className="text-base font-semibold text-slate-900">Kept separate from this answer</h2>
      <p className="mt-1 text-slate-600">The answer above is about demonstrated work only. It does not promise a vacancy or an appointment.</p>
      <dl className="mt-3 grid gap-3 sm:grid-cols-4">{facts.map(([k, v]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="font-medium text-slate-900">{v}</dd></div>)}</dl>
    </section>
  );
}

export function RecheckBox({ profile, onDone }: { profile: Profile; onDone: () => void }) {
  const [state, setState] = useState<{ busy?: boolean; text?: string; bad?: boolean }>({});
  async function run() {
    setState({ busy: true });
    try {
      const p = await aiApi.recheck(profile.employee.id, profile.target_role.id);
      setState({ text: p.version === profile.version ? "Nothing changed." : `Version ${p.version} was added. The earlier versions stay as they were.` }); onDone();
    } catch (e) { setState({ bad: true, text: e instanceof Error ? e.message : "Could not check again." }) }
  }
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 text-sm shadow-xs">
      <p className="text-slate-700">This answer uses knowledge release <span className="font-medium text-slate-900">{profile.knowledge_release_id}</span>.{state.text && <span role={state.bad ? "alert" : "status"} className={`ml-2 ${state.bad ? "text-red-700" : "text-emerald-700"}`}>{state.text}</span>}</p>
      <button type="button" disabled={state.busy} onClick={() => void run()} className={`${btn} border border-slate-200 bg-white text-slate-700`}>{state.busy ? "Checking..." : "Check again with the current release"}</button>
    </section>
  );
}
