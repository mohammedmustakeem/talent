"use client";

// HR writes the company's own rules here. They are added to the TalentOS rules and can only make the check stricter.
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { aiApi } from "@/lib/api-ai";
import type { CompanyRule, CompanyRuleInput, CompanyRuleType, Role } from "@/lib/types";

const box = "rounded-xl border border-slate-200 bg-white p-5 shadow-xs";
const field = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20";
const plain = "rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const main = "rounded-lg bg-[#0B4FCD] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a45b3] disabled:opacity-50";
const TYPES: Record<CompanyRuleType, string> = {
  min_events: "More separate examples are needed", min_behaviours: "More different behaviours are needed", min_quality: "Better evidence is needed", needs_outcome: "Every example needs a result",
  manual: "Own condition, confirmed by HR for each person", setting: "Change a TalentOS setting",
};
const SETTINGS: Record<string, string> = { "CFG-01": "Lowest number of separate events (2 to 10)", "CFG-02": "Lowest number of different dates (2 to 10)", "CFG-05": "Use only evidence from the last … days (30 to 3650)", "CFG-07": "Most questions per note (0 to 2)" };
const EMPTY: CompanyRuleInput = { title: "", type: "min_events", role_id: null, competency_id: null, config_id: null, value: "3", reason: "" };
const FIRST: Record<CompanyRuleType, string | null> = { min_events: "3", min_behaviours: "2", min_quality: "strong", needs_outcome: null, manual: null, setting: "3" };
const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export function CompanyRulesPanel() {
  const [rules, setRules] = useState<CompanyRule[] | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [skills, setSkills] = useState<{ id: string; title: string }[]>([]);
  const [form, setForm] = useState<CompanyRuleInput>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([aiApi.listCompanyRules(), api.listRoles(), aiApi.listCompetencies()])
      .then(([a, b, c]) => { if (active) { setRules(a); setRoles(b); setSkills(c) } })
      .catch((e) => { if (active) { setError(message(e)); setRules([]) } });
    return () => { active = false };
  }, []);

  async function run(work: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await work() } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  const save = () => run(async () => { const r = await aiApi.createCompanyRule(form); setRules((old) => [r, ...(old ?? [])]); setForm(EMPTY) });
  const change = (id: string, to: "approved" | "retired") => run(async () => setRules(await aiApi.setCompanyRule(id, to)));
  const set = (x: Partial<CompanyRuleInput>) => setForm((f) => ({ ...f, ...x }));
  const nameOf = (r: CompanyRule) => [r.role_id ? roles.find((x) => x.id === r.role_id)?.title ?? r.role_id : "All roles", r.type === "setting" ? SETTINGS[r.config_id ?? ""] : r.type === "manual" ? null : r.competency_id ? skills.find((x) => x.id === r.competency_id)?.title ?? r.competency_id : "All skills"].filter(Boolean).join(" · ");
  const skill = !["manual", "setting"].includes(form.type);

  return (
    <div className="space-y-6">
      <section className={box}>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">Company rules</h1>
        <p className="mt-1 text-sm text-slate-500">Your own conditions, on top of the TalentOS rules. A company rule can make a check stricter. It can never make it easier.</p>
      </section>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <form className={box} onSubmit={(e) => { e.preventDefault(); void save() }}>
        <h2 className="text-base font-semibold text-slate-900">Add a rule</h2>
        <div className="mt-3 grid gap-4 text-sm text-slate-700 sm:grid-cols-2">
          <label>Kind of rule<select className={field} value={form.type} onChange={(e) => { const type = e.target.value as CompanyRuleType; set({ type, value: FIRST[type], config_id: type === "setting" ? "CFG-01" : null, competency_id: null, role_id: type === "setting" ? null : form.role_id }) }}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>{form.type === "manual" ? "Condition" : "Name"}<input required className={field} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder={form.type === "manual" ? "Safety certificate is valid" : "Three examples of delegation"} /></label>
          {form.type !== "setting" && <label>Role<select className={field} required={form.type === "manual"} value={form.role_id ?? ""} onChange={(e) => set({ role_id: e.target.value || null })}><option value="">{form.type === "manual" ? "Choose a role" : "All roles"}</option>{roles.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select></label>}
          {skill && <label>Skill<select className={field} value={form.competency_id ?? ""} onChange={(e) => set({ competency_id: e.target.value || null })}><option value="">All skills</option>{skills.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
          {form.type === "setting" && <label>Setting<select className={field} value={form.config_id ?? ""} onChange={(e) => set({ config_id: e.target.value })}>{Object.entries(SETTINGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
          {form.type === "min_quality" ? <label>Lowest quality<select className={field} value={form.value ?? ""} onChange={(e) => set({ value: e.target.value })}><option value="moderate">Moderate</option><option value="strong">Strong</option></select></label>
            : FIRST[form.type] !== null && <label>Number<input type="number" required className={field} value={form.value ?? ""} onChange={(e) => set({ value: e.target.value })} /></label>}
          <label className="sm:col-span-2">Why does the company need it?<input required className={field} value={form.reason} onChange={(e) => set({ reason: e.target.value })} /></label>
        </div>
        <button type="submit" disabled={busy} className={`${main} mt-4`}>Save as draft</button>
      </form>
      <section className={box}>
        <h2 className="text-base font-semibold text-slate-900">Your rules</h2>
        <p className="mt-1 text-sm text-slate-500">A draft has no effect until you approve it. Approving or retiring a rule updates the results, and earlier versions stay.</p>
        {rules === null ? <p className="mt-4 text-sm text-slate-500">Loading…</p> : rules.length === 0 ? <p className="mt-4 text-sm text-slate-500">No company rules yet.</p> : (
          <ul className="mt-4 divide-y divide-slate-200">
            {rules.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-slate-900">{r.title} <span className="ml-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{r.status}</span></p>
                  <p className="text-slate-600">{TYPES[r.type]}{r.value ? `: ${r.value}` : ""}</p>
                  <p className="text-slate-500">{nameOf(r)}</p><p className="text-slate-500">Reason: {r.reason}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {r.status === "draft" && <button type="button" disabled={busy} className={plain} onClick={() => void change(r.id, "approved")}>Approve</button>}
                  {r.status !== "retired" && <button type="button" disabled={busy} className={plain} onClick={() => void change(r.id, "retired")}>Retire</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** HR confirms the prerequisites and own conditions of a role for one person. Put it on the readiness page, for HR only. */
export function ConditionsBox({ employeeId, roleId, onSaved }: { employeeId: string; roleId: string; onSaved: () => void }) {
  const [list, setList] = useState<{ id: string; title: string; state: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { let active = true; aiApi.listPrerequisites(employeeId, roleId).then((x) => { if (active) setList(x) }).catch((e) => { if (active) setError(message(e)) }); return () => { active = false } }, [employeeId, roleId]);
  if (!list.length && !error) return null;
  return (
    <section className={box}>
      <h2 className="text-base font-semibold text-slate-900">Conditions to confirm</h2>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {list.map((p) => (
        <label key={p.id} className="mt-3 flex items-center justify-between gap-4 text-sm text-slate-700">{p.title}
          <select className="rounded-lg border border-slate-200 bg-white px-3 py-2" value={p.state} onChange={async (e) => { setError(null); try { setList(await aiApi.setPrerequisite(employeeId, roleId, p.id, e.target.value as "met" | "not_met" | "unknown")); onSaved() } catch (x) { setError(message(x)) } }}><option value="unknown">Not checked yet</option><option value="met">Met</option><option value="not_met">Not met</option></select>
        </label>
      ))}
    </section>
  );
}
