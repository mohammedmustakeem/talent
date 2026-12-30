// The active Master RAG in the form that the rules, the AI prompt and the reports use. The stored rows stay unchanged.
import type { SupabaseClient } from "@supabase/supabase-js";
import { defaultConfig, type RuleConfig } from "./config";

export interface Diagnosis { id: string; competency: string; expected: string; contrary: string; alternative: string; probe: string; trial: string; success: string; practice: string; sponsor: string; evidence_check: string; explanation_pair: string }
export interface Behaviour { id: string; anchor_id: string; classification: "critical" | "enabling" | "differentiating"; observable: string }
export interface PatternDef { pattern_id: string; title: string; direction: string; expected_scope_min: number; expected_scope_max: number; competency_ids: string[]; required_signal_ids: string[]; counter_signal_ids: string[]; min_distinct_events: number; min_distinct_dates: number }
export interface Seed { competency_id: string; relevance: "critical" | "supporting" | "not_applicable"; expected_anchor_id: string | null; expected_consistency: number | null }
export interface Guidance { interpretation: string; conditional_failure: string; success_condition: string }
export interface Signal { signal_id: string; pattern_id: string; description: string }
/** Anchors, diagnosis and development are found by competency and level, for example "E07-L3". */
export interface Knowledge {
  config: RuleConfig; competencies: Map<string, { title: string; definition: string }>; anchors: Map<string, string>; diagnosis: Map<string, Diagnosis>; development: Map<string, { assignment: string; proof: string }>;
  behaviours: Map<string, Behaviour>; behavioursOf: Map<string, Behaviour[]>; nudges: Map<string, string>; patterns: PatternDef[]; signals: Map<string, Signal>; guidance: Map<string, Guidance>;
  explanations: Map<string, { context_hypothesis: string; comparison: string }>; seeds: Map<string, Seed[]>;
}
type Rec = { kind: string; id: string; data: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
const USED = ["Competencies", "Level anchors", "Diagnosis", "Development", "Behaviours", "Nudges", "Intelligence patterns", "Pattern signals", "Pattern guidance", "Competing explanations", "Role seed expectations", "Policy config"];

export function buildKnowledge(release: string, rows: Rec[]): Knowledge {
  const of = (k: string) => rows.filter(r => r.kind === k).map(r => r.data), by = <T,>(k: string, key: (d: Rec["data"]) => string, val: (d: Rec["data"]) => T) => new Map(of(k).map(d => [key(d), val(d)] as [string, T]));
  const cfg = (id: string) => of("Policy config").find(c => c.config_id === id)?.default_value, behavioursOf = new Map<string, Behaviour[]>(), seeds = new Map<string, Seed[]>();
  for (const b of of("Behaviours")) behavioursOf.set(b.anchor_id, [...(behavioursOf.get(b.anchor_id) ?? []), b as Behaviour]);
  for (const s of of("Role seed expectations")) seeds.set(s.template_id, [...(seeds.get(s.template_id) ?? []), s as Seed]);
  return {
    config: { ...defaultConfig, release_id: release, min_events: Math.max(2, cfg("CFG-01") ?? 2), min_dates: Math.max(2, cfg("CFG-02") ?? 2), max_questions: Math.min(2, cfg("CFG-07") ?? 2) },
    competencies: by("Competencies", d => d.id, d => ({ title: d.name, definition: d.definition })), anchors: by("Level anchors", d => d.id, d => d.behavior), diagnosis: by("Diagnosis", d => d.id, d => d as Diagnosis),
    development: by("Development", d => `${d.competency_id}-L${d.target_level}`, d => ({ assignment: d.assignment, proof: d.proof })), behaviours: by("Behaviours", d => d.id, d => d as Behaviour), behavioursOf, nudges: by("Nudges", d => d.competency_id, d => d.question),
    patterns: of("Intelligence patterns") as PatternDef[], signals: by("Pattern signals", d => d.signal_id, d => d as Signal), guidance: by("Pattern guidance", d => d.pattern_id, d => d as Guidance),
    explanations: by("Competing explanations", d => d.id, d => d as { context_hypothesis: string; comparison: string }), seeds,
  };
}
const ok = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data };
let cache: { key: string; know: Knowledge } | null = null; // a used release never changes, so each server reads it once
export async function activeKnowledge(admin: SupabaseClient): Promise<Knowledge> {
  const rel = ok(await admin.from("knowledge_releases").select("id, loaded_at").eq("status", "active").maybeSingle()) as { id: string; loaded_at: string } | null;
  if (!rel) throw new Error("No knowledge release is active");
  const key = `${rel.id}|${rel.loaded_at}`; if (cache?.key === key) return cache.know;
  const rows: Rec[] = [];
  for (let from = 0; ; from += 1000) { const part = ok(await admin.from("knowledge_records").select("kind, id, data").eq("release_id", rel.id).in("kind", USED).order("kind").order("id").range(from, from + 999)) as Rec[]; rows.push(...part); if (part.length < 1000) break }
  if (!rows.some(r => r.kind === "Diagnosis")) throw new Error(`Release ${rel.id} is not a Master RAG. Load Master.json and activate it.`);
  cache = { key, know: buildKnowledge(rel.id, rows) }; return cache.know;
}
