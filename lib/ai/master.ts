// Reads the client's Master.json exactly as supplied. Every table, row and field is kept. Nothing is renamed or dropped.
import type { SupabaseClient } from "@supabase/supabase-js";
import FIELDS from "./master-fields.json";

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export interface TableReport { table: string; received: number; accepted: number; quarantined: number; rejected: number }
export interface MasterCheck { release: string; production_enabled: boolean; records: { kind: string; id: string; data: Row }[]; tables: TableReport[]; errors: string[] }
/** Stable keys from the README. Tables without one use table + row number. */
const KEYS: Record<string, string[]> = {
  "Role seed expectations": ["template_id", "competency_id"], "Potential links": ["competency_id", "dimension_id"], "Intelligence schema": ["entity", "field"], Nudges: ["competency_id"], "Potential context rules detail": ["competency_id"], "Pattern signals": ["signal_id"],
  "Intelligence patterns": ["pattern_id"], "Pattern guidance": ["pattern_id"], "Policy config": ["config_id"], "Engine rules": ["rule_id"], "Role scope rules": ["rule_id"], "Evidence quality": ["quality_id"], "Trajectory rules": ["trajectory_id"], "Outlook rules": ["outlook_id"], "Routing rules detail": ["route_id"], Ratings: ["code"],
};
/** Client data leaves these out in 144 of 192 rows. The Data Dictionary marks them as possibly empty. */
const OPTIONAL = ["Diagnosis.false_signal", "Diagnosis.focus"];
const fields = FIELDS as Record<string, string[]>;

export function checkMaster(masterText: string, manifestText: string): MasterCheck {
  const out: MasterCheck = { release: "", production_enabled: false, records: [], tables: [], errors: [] };
  let m: Row, h: Row; try { m = JSON.parse(masterText); h = JSON.parse(manifestText) } catch { out.errors.push("Master.json or Manifest.json is not valid JSON"); return out }
  if (!m?.tables || typeof m.release !== "string" || !m.release || !h?.counts) { out.errors.push("Master.json needs release and tables; Manifest.json needs counts"); return out }
  out.release = m.release; out.production_enabled = m.production_enabled === true;
  if (h.release !== m.release) out.errors.push(`The manifest is for ${h.release}, the file is ${m.release}`);
  const T = m.tables as Record<string, Row[]>, rowsOf = (t: string) => (Array.isArray(T[t]) ? T[t] : []), ids = (t: string, k = "id") => new Set(rowsOf(t).map(r => r?.[k]));
  const C = ids("Competencies"), A = ids("Level anchors"), D = ids("Diagnosis"), B = ids("Behaviours"), P = ids("Intelligence patterns", "pattern_id"), S = ids("Pattern signals", "signal_id"), X = ids("Competing explanations"), POT = ids("Potential behaviors"), R = ids("Research");
  const all = (list: unknown, set: Set<unknown>) => Array.isArray(list) && list.every(x => set.has(x));
  const link: Record<string, (r: Row) => boolean> = {
    "Level anchors": r => C.has(r.competency_id) && r.id === `${r.competency_id}-L${r.level}` && r.level >= 1 && r.level <= 4, Development: r => C.has(r.competency_id) && r.target_level >= 1 && r.target_level <= 4, Nudges: r => C.has(r.competency_id),
    "Role seed expectations": r => C.has(r.competency_id) && ["critical", "supporting", "not_applicable"].includes(r.relevance) && (r.relevance === "not_applicable" ? r.expected_anchor_id === null : A.has(r.expected_anchor_id)),
    Behaviours: r => A.has(r.anchor_id) && D.has(r.diagnostic_id) && ["critical", "enabling", "differentiating"].includes(r.classification), Diagnosis: r => A.has(r.id) && all(r.action_ids, B) && all(r.patterns, P) && all(r.potential, POT) && X.has(r.explanation_pair),
    "Intelligence patterns": r => all(r.competency_ids, C) && all(r.required_signal_ids, S) && all(r.counter_signal_ids, S) && r.min_distinct_events >= 2 && r.min_distinct_dates >= 2 && r.expected_scope_min <= r.expected_scope_max,
    "Pattern signals": r => P.has(r.pattern_id) && all(r.competency_ids, C) && ["support", "counter"].includes(r.signal_type), "Pattern guidance": r => P.has(r.pattern_id), "Action tests": r => B.has(r.id) && X.has(r.pair), "Competing explanations": r => all(r.research, R),
    "Functional skills": r => X.has(r.explanation_pair), "Potential links": r => C.has(r.competency_id), "Potential context rules detail": r => C.has(r.competency_id) && all(r.behavior_candidates, POT),
  };
  for (const name of new Set([...Object.keys(fields), ...Object.keys(T), ...Object.keys(h.counts)])) {
    const rows = rowsOf(name), t: TableReport = { table: name, received: rows.length, accepted: 0, quarantined: 0, rejected: 0 }, seen = new Set<string>(); out.tables.push(t);
    if (!fields[name]) out.errors.push(`${name}: this table is not supported yet`);
    if (rows.length !== h.counts[name]) out.errors.push(`${name}: the manifest says ${h.counts[name] ?? 0}, the file has ${rows.length}`);
    rows.forEach((r, i) => {
      if (!fields[name]) { t.rejected++; return }
      if (!r || typeof r !== "object") { t.rejected++; out.errors.push(`${name} row ${i + 1}: not a record`); return }
      const keys = KEYS[name] ?? (fields[name].includes("id") ? ["id"] : null), id = keys ? keys.map(k => r[k]).join("|") : `row-${String(i + 1).padStart(3, "0")}`;
      const bad = keys?.some(k => typeof r[k] !== "string" || !r[k]) ? "no ID" : seen.has(id) ? "duplicate ID" : [...Object.keys(r).filter(k => !fields[name].includes(k)).map(k => `unknown field ${k}`), ...fields[name].filter(k => !(k in r) && !OPTIONAL.includes(`${name}.${k}`)).map(k => `field ${k} is missing`)].join(", ");
      seen.add(id);
      if (bad) { t.rejected++; out.errors.push(`${name} ${id}: ${bad}`); return }
      let good = false; try { good = link[name]?.(r) ?? true } catch { /* wrong type */ }
      if (!good) { t.quarantined++; out.errors.push(`${name} ${id}: a link or value is not valid`); return }
      t.accepted++; out.records.push({ kind: name, id, data: r });
    });
  }
  return out;
}

const ok = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data };
export const sha256 = async (text: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, "0")).join("");
export class UsedRelease extends Error {}
/** Loads a release as "staged". Nothing changes until an admin activates it. Loading the same file twice adds nothing. */
export async function importMaster(admin: SupabaseClient, masterText: string, manifestText: string): Promise<MasterCheck> {
  const c = checkMaster(masterText, manifestText); if (!c.release) return c;
  const want = (JSON.parse(manifestText) as Row).sha256?.["Master.json"]; if (want && want !== (await sha256(masterText))) c.errors.push("Master.json was changed after the manifest was made (checksum differs)");
  const old = ok(await admin.from("knowledge_releases").select("status").eq("id", c.release).maybeSingle()) as { status: string } | null;
  if (old && old.status !== "staged") throw new UsedRelease(`Release ${c.release} was already used. Changed content needs a new release ID.`);
  ok(await admin.from("knowledge_releases").upsert({ id: c.release, status: "staged", imported: 0, rejected: Math.max(1, c.errors.length), errors: ["Import did not finish"], production_enabled: c.production_enabled }));
  ok(await admin.from("knowledge_records").delete().eq("release_id", c.release));
  for (let i = 0; i < c.records.length; i += 200) ok(await admin.from("knowledge_records").insert(c.records.slice(i, i + 200).map(r => ({ release_id: c.release, ...r }))));
  ok(await admin.from("knowledge_releases").update({ imported: c.records.length, rejected: c.errors.length, errors: c.errors.slice(0, 200), report: c.tables, loaded_at: new Date().toISOString() }).eq("id", c.release));
  return c;
}
