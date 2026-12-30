"use client";

// The written reports: employee, manager, CHRO. All three come from the same saved assessment.
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { aiApi } from "@/lib/api-ai";
import type { Audience, Report, Role, User } from "@/lib/types";

const select = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900";
const LABEL: Record<Audience, string> = { employee: "Employee report", manager: "Manager report", chro: "CHRO report" };

export function ReportView({ user, employeeId, startRole }: { user: User; employeeId: string; startRole: string | null }) {
  const own = user.employee_id === employeeId, allowed: Audience[] = user.role === "hr" ? (own ? ["employee", "chro"] : ["chro", "manager", "employee"]) : own ? ["employee"] : ["manager"];
  const [audience, setAudience] = useState<Audience>(allowed[0]);
  const [role, setRole] = useState(startRole ?? "");
  const [roles, setRoles] = useState<Role[]>([]);
  const [state, setState] = useState<{ key: string; report?: Report; error?: string }>({ key: "" });
  const key = `${employeeId}|${audience}|${role}`, now = state.key === key ? state : null, report = now?.report;

  useEffect(() => { let active = true; api.listRoles().then((r) => { if (active) setRoles(r.filter((x) => x.status === "approved")) }).catch(() => {}); return () => { active = false } }, []);
  useEffect(() => {
    let active = true;
    aiApi.getReport(employeeId, audience, role || null).then((r) => { if (active) setState({ key, report: r }) }).catch((e) => { if (active) setState({ key, error: e instanceof Error ? e.message : "Unable to load the report" }) });
    return () => { active = false };
  }, [employeeId, audience, role, key]);

  return (
    <div className="space-y-6">
      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-700 shadow-xs sm:grid-cols-[1fr_1fr_auto] sm:items-end print:hidden">
        <label>Report<select className={select} value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>{allowed.map((a) => <option key={a} value={a}>{LABEL[a]}</option>)}</select></label>
        <label>Compare with a role<select className={select} value={role} onChange={(e) => setRole(e.target.value)}><option value="">Current job only</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
        <button type="button" disabled={!report} onClick={() => window.print()} className="rounded-lg bg-[#0B4FCD] px-4 py-2 font-medium text-white hover:bg-[#0a45b3] disabled:opacity-50">Print or save as PDF</button>
      </section>
      {now?.error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{now.error}</p>}
      {!now && <p className="text-sm text-slate-500" aria-busy="true">Loading the report…</p>}
      {report && (
        <article className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 print:border-0 print:p-0 print:shadow-none">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{LABEL[report.audience]}: {report.person}</h1>
          <p className="mt-1 text-sm text-slate-500">{report.role}{report.target_role ? `, compared with ${report.target_role}` : ""}. Version {report.version}, {new Date(report.as_of).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Review state: {report.review_state}.</p>
          {report.sections.map((s) => (
            <section key={s.heading} className="mt-6 break-inside-avoid">
              <h2 className="text-base font-semibold text-slate-900">{s.heading}</h2>
              <div className="mt-2 max-w-prose space-y-2 text-sm leading-6 text-slate-700">{s.lines.map((l, i) => <p key={i}>{l.text}</p>)}</div>
            </section>
          ))}
        </article>
      )}
    </div>
  );
}
