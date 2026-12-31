"use client";

// What the active knowledge contains, what this version uses, and what comes later (FRS 3.0, part G).
import { useEffect, useState } from "react";
import { aiApi } from "@/lib/api-ai";
import type { Coverage } from "@/lib/types";

const LATER: [string, string][] = [
  ["Phase 1B", "All other patterns, monthly business results, client frameworks, document import, council reports in Excel and PowerPoint, dashboards, company-wide findings"],
  ["Phase 2", "Career Honeycomb discovery, recorded and live voice"],
  ["Integrated delivery", "Android and iOS apps, one HRIS connector, single sign-on"],
  ["Phase 3, separate approval", "Calibrated outcome probabilities"],
];
const card = "rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6";

export function MvpCoverage() {
  const [data, setData] = useState<Coverage | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { aiApi.getCoverage().then(setData).catch((e) => setError(e instanceof Error ? e.message : "Could not load.")) }, []);
  if (error) return <p role="alert" className="text-sm text-red-700">{error}</p>;
  if (!data) return <p className="text-sm text-slate-500">Loading...</p>;
  return (
    <div className="space-y-4 text-sm text-slate-700">
      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">Loaded knowledge</h2>
        <p className="mt-2">{data.release}: {data.competencies} competencies, {data.anchors} level anchors, {data.behaviours} behaviours.</p>
      </section>
      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">Functional libraries ({data.libraries.length})</h2>
        <p className="mt-1 text-slate-500">Loaded from the Master RAG. Assessing people on these skills is part of Phase 1B.</p>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          {data.libraries.map((l) => <div key={l.name}><dt className="font-semibold text-slate-900">{l.name}</dt><dd className="mt-1">{l.skills.join(", ")}</dd></div>)}
        </dl>
      </section>
      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">Patterns</h2>
        <p className="mt-2 font-medium text-slate-900">Running in this version ({data.patterns_running.length})</p>
        <ul className="mt-1 list-disc pl-5">{data.patterns_running.map((p) => <li key={p.id}>{p.id} {p.title}</li>)}</ul>
        <details className="mt-3"><summary className="cursor-pointer font-medium text-slate-900">Loaded, not running yet ({data.patterns_waiting.length})</summary><p className="mt-2">{data.patterns_waiting.map((p) => `${p.id} ${p.title}`).join(", ")}</p></details>
      </section>
      <section className={card}>
        <h2 className="text-base font-semibold text-slate-900">Comes later</h2>
        <dl className="mt-3 space-y-3">{LATER.map(([k, v]) => <div key={k}><dt className="font-semibold text-slate-900">{k}</dt><dd className="mt-0.5">{v}</dd></div>)}</dl>
      </section>
    </div>
  );
}
