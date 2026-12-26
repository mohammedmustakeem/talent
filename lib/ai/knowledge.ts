// Checks a knowledge file before anything is saved. The client's own format gets mapped to this shape first.
import type { SupabaseClient } from "@supabase/supabase-js";
import { defaultConfig, type PatternDef, type RuleConfig } from "./config";

export const KINDS = ["competency", "anchor", "functional_skill", "nudge", "development", "potential", "pattern", "rule", "config"] as const;
export interface KnowledgeRecord { kind: (typeof KINDS)[number]; id: string; data: Record<string, unknown> }
export interface KnowledgeFile { release_id: string; counts: Record<string, number>; records: KnowledgeRecord[] }
/** Counts promised in FRS FR-07. A difference is a warning, so that a partial file can still be checked. */
export const FRS_COUNTS: Record<string, number> = { competency: 48, anchor: 192, functional_skill: 48, nudge: 48, development: 192, potential: 9 };

export function checkKnowledge(file: KnowledgeFile) {
  const errors: string[] = [], warnings: string[] = [], accepted: KnowledgeRecord[] = [], seen = new Set<string>();
  if (!file || typeof file.release_id !== "string" || !file.release_id || !Array.isArray(file.records) || !file.counts) return { accepted, rejected: 0, errors: ["The file needs release_id, counts and records"], warnings };
  const competencies = new Set(file.records.filter(r => r?.kind === "competency").map(r => r.id));
  for (const r of file.records) {
    const d = r?.data, name = `${r?.kind} ${r?.id}`, why: string[] = [];
    if (!r || !KINDS.includes(r.kind)) why.push("unknown kind"); if (!r?.id) why.push("no ID"); if (!d || typeof d !== "object") why.push("no data");
    if (seen.has(name)) why.push("duplicate ID"); seen.add(name);
    if (d && r.kind === "competency" && !d.title) why.push("no title");
    if (d && ["anchor", "development"].includes(r.kind)) { if (!competencies.has(String(d.competency_id))) why.push(`competency ${d.competency_id} does not exist`); if (!["L1", "L2", "L3", "L4"].includes(String(d.level))) why.push(`level ${d.level} does not exist`) }
    if (d && r.kind === "pattern") {
      const s = d.signals, c = d.counter_signals;
      if (!Array.isArray(s) || !s.length || !Array.isArray(c)) why.push("signals are missing");
      else for (const x of [...s, ...c]) { if (!competencies.has(x?.competency_id)) why.push(`competency ${x?.competency_id} does not exist`); if (!["supporting", "contrary"].includes(x?.direction)) why.push("wrong signal direction") }
    }
    if (d && r.kind === "config") for (const [k, v] of Object.entries(d)) { if (k === "release_id" || !(k in defaultConfig)) why.push(`unknown setting ${k}`); else if (typeof v !== "number" || v < 0 || (["min_events", "min_dates"].includes(k) && (!Number.isInteger(v) || v < 2)) || (k === "max_questions" && (!Number.isInteger(v) || v > 2))) why.push(`${k} has an invalid value`) }
    if (why.length) errors.push(`${name}: ${why.join(", ")}`); else accepted.push(r);
  }
  const count = (k: string) => file.records.filter(r => r?.kind === k).length;
  for (const k of new Set([...Object.keys(file.counts), ...KINDS])) if (count(k) !== (file.counts[k] ?? 0)) errors.push(`${k}: the manifest says ${file.counts[k] ?? 0}, the file has ${count(k)}`);
  for (const [k, n] of Object.entries(FRS_COUNTS)) if (count(k) !== n) warnings.push(`${k}: the FRS expects ${n}, the file has ${count(k)}`);
  return { accepted, rejected: errors.length, errors, warnings };
}

const ok = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data };
/** Loads a file as "staged". It changes nothing until an admin activates it. Loading the same file twice adds nothing. */
export async function importRelease(admin: SupabaseClient, file: KnowledgeFile) {
  const check = checkKnowledge(file); if (!file?.release_id) return check;
  const old = ok(await admin.from("knowledge_releases").select("status").eq("id", file.release_id).maybeSingle()) as { status: string } | null;
  if (old && old.status !== "staged") throw new Error(`Release ${file.release_id} was already used. Give the changed file a new release_id.`);
  ok(await admin.from("knowledge_releases").upsert({ id: file.release_id, status: "staged", imported: 0, rejected: Math.max(1, check.rejected), errors: ["Import did not finish"] }));
  ok(await admin.from("knowledge_records").delete().eq("release_id", file.release_id));
  for (let i = 0; i < check.accepted.length; i += 200) ok(await admin.from("knowledge_records").insert(check.accepted.slice(i, i + 200).map(r => ({ release_id: file.release_id, kind: r.kind, id: r.id, data: r.data }))));
  ok(await admin.from("knowledge_releases").update({ imported: check.accepted.length, rejected: check.rejected, errors: check.errors }).eq("id", file.release_id));
  return check;
}
/** Rules and patterns of the active release. */
export async function activeKnowledge(admin: SupabaseClient): Promise<{ config: RuleConfig; patterns: PatternDef[] }> {
  const rel = ok(await admin.from("knowledge_releases").select("id").eq("status", "active").maybeSingle()) as { id: string } | null;
  if (!rel) throw new Error("No knowledge release is active");
  const rows = ok(await admin.from("knowledge_records").select("kind, id, data").eq("release_id", rel.id).in("kind", ["config", "pattern"])) as KnowledgeRecord[];
  return { config: { ...defaultConfig, ...Object.assign({}, ...rows.filter(r => r.kind === "config").map(r => r.data)), release_id: rel.id }, patterns: rows.filter(r => r.kind === "pattern").map(r => ({ ...r.data, pattern_id: r.id }) as unknown as PatternDef) };
}
