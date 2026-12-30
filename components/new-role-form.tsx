"use client";

// HR creates a role. TalentOS proposes all 48 rows for its level. HR then edits and approves it on the role page.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { aiApi } from "@/lib/api-ai";
import type { Level } from "@/lib/types";

const field = "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900";
export function NewRoleForm() {
  const router = useRouter();
  const [form, setForm] = useState<{ title: string; function: string; level: Level }>({ title: "", function: "", level: "L1" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try { const role = await aiApi.proposeRole(form); router.push(`/roles/${role.id}`) } catch (x) { setError(x instanceof Error ? x.message : "The role was not created"); setBusy(false) }
  }
  return (
    <form onSubmit={save} className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-700 shadow-xs">
      <h2 className="text-base font-semibold text-slate-900">New role</h2>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        <label>Title<input required className={field} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <label>Function<input required className={field} value={form.function} onChange={(e) => setForm({ ...form, function: e.target.value })} /></label>
        <label>Level<select className={field} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value as Level })}><option value="L1">L1: own work</option><option value="L2">L2: leads people</option><option value="L3">L3: leads leaders</option><option value="L4">L4: leads the organisation</option></select></label>
      </div>
      <button type="submit" disabled={busy} className="mt-4 rounded-lg bg-[#0B4FCD] px-4 py-2 font-medium text-white disabled:opacity-50">{busy ? "Creating…" : "Create with proposed rows"}</button>
      {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
    </form>
  );
}
