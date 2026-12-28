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
    const wants: Record<string, string[]> = { competency: ["title", "shows", "against"], anchor: ["shows", "against"], functional_skill: ["function", "title"], nudge: ["question"], development: ["stretch", "proof"], potential: ["dimension", "title"], pattern: ["explanation"], rule: ["title"] };
    if (d) for (const f of wants[r.kind] ?? []) if (typeof d[f] !== "string" || !(d[f] as string).trim()) why.push(`${f} is empty`);
    if (d && r.kind === "nudge" && !competencies.has(String(d.competency_id))) why.push(`competency ${d.competency_id} does not exist`);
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
  const have = new Set(file.records.filter(r => r?.kind === "anchor").map(r => `${r.data?.competency_id}-${r.data?.level}`)); // no silent gap: name every missing standard
  for (const c of competencies) { const gap = ["L1", "L2", "L3", "L4"].filter(l => !have.has(`${c}-${l}`)); if (gap.length) warnings.push(`competency ${c} has no anchor for ${gap.join(", ")}`) }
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
export interface Knowledge { config: RuleConfig; patterns: PatternDef[]; competencies: Map<string, { title: string; shows: string; against: string }>; anchors: Map<string, string>; nudges: Map<string, string>; development: Map<string, { stretch: string; proof: string }> }
/** Everything the assessment uses from the active release. Anchors and development are found by "competency-level", for example E07-L3. */
export async function activeKnowledge(admin: SupabaseClient): Promise<Knowledge> {
  const rel = ok(await admin.from("knowledge_releases").select("id").eq("status", "active").maybeSingle()) as { id: string } | null;
  if (!rel) throw new Error("No knowledge release is active");
  const rows: KnowledgeRecord[] = [];
  for (let from = 0; ; from += 500) { const part = ok(await admin.from("knowledge_records").select("kind, id, data").eq("release_id", rel.id).in("kind", ["config", "pattern", "competency", "anchor", "nudge", "development"]).order("kind").order("id").range(from, from + 499)) as KnowledgeRecord[]; rows.push(...part); if (part.length < 500) break }
  const of = (k: string) => rows.filter(r => r.kind === k), level = (r: KnowledgeRecord) => `${r.data.competency_id}-${r.data.level}`;
  return {
    config: { ...defaultConfig, ...Object.assign({}, ...of("config").map(r => r.data)), release_id: rel.id }, patterns: of("pattern").map(r => ({ ...r.data, pattern_id: r.id }) as unknown as PatternDef),
    competencies: new Map(of("competency").map(r => [r.id, r.data as { title: string; shows: string; against: string }])), anchors: new Map(of("anchor").map(r => [level(r), String(r.data.shows)])),
    nudges: new Map(of("nudge").map(r => [String(r.data.competency_id), String(r.data.question)])), development: new Map(of("development").map(r => [level(r), r.data as { stretch: string; proof: string }])),
  };
}
