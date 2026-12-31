"use client";

// HR chooses the normal next step after this role. The readiness page then opens with it.
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Role } from "@/lib/types";

export function NextRoleSelect({ role }: { role: Role }) {
  const [roles, setRoles] = useState<Role[]>([]);
  const [value, setValue] = useState(role.next_role_id ?? "");
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => { let active = true; api.listRoles().then((r) => { if (active) setRoles(r.filter((x) => x.id !== role.id)) }).catch(() => {}); return () => { active = false } }, [role.id]);
  async function save(next: string) {
    const before = value; setValue(next); setNote(null);
    try { await api.setNextRole(role.id, next || null); setNote("Saved") } catch (e) { setValue(before); setNote(e instanceof Error ? e.message : "Not saved") }
  }
  return (
    <label className="block rounded-xl border border-slate-200 bg-white p-5 text-sm font-medium text-slate-800 shadow-xs">
      Normal next role after {role.title}
      <select value={value} onChange={(e) => void save(e.target.value)} className="mt-2 block h-11 w-full max-w-md rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm leading-normal text-slate-900">
        <option value="">None</option>
        {roles.map((r) => <option key={r.id} value={r.id}>{r.title} ({r.level})</option>)}
      </select>
      <span role="status" className="mt-1 block text-xs font-normal text-slate-500">{note}</span>
    </label>
  );
}
