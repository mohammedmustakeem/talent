// Readiness is decided here by plain code. No AI call. Sources: FRS NR-03 to NR-06, FR-20, FR-34, 12.3.
import type { CompanyRule, Evidence, Pattern, Quality, ReadinessStatus, RequirementStatus, RoleRow } from "../types";
import { rulePasses, type Shown } from "./company-rules";
import { defaultConfig, type RuleConfig } from "./config";
import type { Knowledge, PatternDef } from "./knowledge";

const rank = (l: string | null) => (l ? Number(l[1]) : 0);
const uniq = <X,>(x: X[]) => [...new Set(x)];
// Two people describing one event share an event_id, so it counts once. While "Same event?" is not answered, it is treated as the same event.
const events = (list: Evidence[]) => uniq(list.map(e => e.possible_same_event_id ?? e.event_id));
const enough = (list: Evidence[], cfg: RuleConfig) => events(list).length >= cfg.min_events && uniq(list.map(e => e.event_date)).length >= cfg.min_dates;
const blocked = (e: Evidence) => e.had_authority === false || e.had_opportunity === false;
const contradicts = (list: Evidence[]) => uniq(list.map(e => e.event_id)).some(id => uniq(list.filter(e => e.event_id === id).map(e => e.direction)).length > 1);

/** Evidence quality table EQ0 to EQ3 of the Master RAG. */
export function evidenceQuality(list: Evidence[]): Quality {
  const n = events(list).length, sources = uniq(list.map(e => e.source.conversation_id)).length;
  return !n ? "insufficient" : n < 2 || uniq(list.map(e => e.event_date)).length < 2 ? "limited" : n >= 3 && sources >= 2 && list.some(e => e.outcome) ? "strong" : "moderate";
}

export interface RequirementResult { competency_id: string; status: RequirementStatus; supporting: Evidence[]; contrary: Evidence[]; blocked: Evidence[]; pending: Evidence[]; early_signal: boolean; /** company rules that are not fulfilled yet */ open_rules: CompanyRule[]; rule_ids: string[]; quality: Quality }

export function assessRequirement(row: Pick<RoleRow, "competency_id" | "expected_level"> & { expected_consistency?: number }, all: Evidence[], cfg: RuleConfig = defaultConfig, rules: CompanyRule[] = []): RequirementResult {
  const mine = all.filter(e => e.competency_id === row.competency_id), accepted = mine.filter(e => e.review_state === "accepted" && e.quality !== "insufficient");
  const fair = accepted.filter(e => !blocked(e)), unfair = accepted.filter(blocked);
  const supporting = fair.filter(e => e.direction === "supporting" && rank(e.observed_level) >= rank(row.expected_level));
  const contrary = fair.filter(e => e.direction === "contrary");
  // A shortfall needs proof that the person really had the authority and the chance. Unknown is not proof.
  const proven = contrary.filter(e => e.had_authority === true && e.had_opportunity === true);
  const lastContrary = contrary.map(e => e.event_date).sort().at(-1) ?? "";
  const sinceContrary = supporting.filter(e => e.event_date > lastContrary);
  const base: RequirementStatus =
    mine.some(e => e.review_state === "conflict") || contradicts(accepted) ? "disputed"
    : !fair.length && unfair.length ? "no_opportunity"
    : enough(sinceContrary, cfg) ? "met"
    : enough(proven, cfg) ? "shortfall"
    : "insufficient_evidence";
  // Company rules can only turn "met" into "not enough evidence yet". They never create a shortfall.
  const shown: Shown = { events: events(sinceContrary).length, behaviours: uniq(sinceContrary.map(e => e.behaviour_id).filter(Boolean)).length, quality: evidenceQuality(sinceContrary), eventsWithOutcome: events(sinceContrary.filter(e => e.outcome)).length, needed: cfg.min_events };
  const open_rules = base === "met" ? rules.filter(r => !rulePasses(r, shown)) : [], needsPerson = base === "met" && row.expected_consistency === 4; // Role Model needs human calibration (ENG-05)
  const status: RequirementStatus = open_rules.length || needsPerson ? "insufficient_evidence" : base;
  return { open_rules, rule_ids: ["ENG-05", "ENG-13", ...rules.map(r => `company:${r.id}`)], quality: evidenceQuality(accepted), competency_id: row.competency_id, status, supporting, contrary, blocked: unfair, pending: mine.filter(e => ["proposed", "clarification"].includes(e.review_state)), early_signal: status === "insufficient_evidence" && fair.length > 0 };
}

export type Prerequisite = { id: string; title: string; state: "met" | "not_met" | "unknown" };
export interface ReadinessInput { role_approved: boolean; requirements: RequirementResult[]; prerequisites: Prerequisite[]; coverage_complete: boolean }
/** null means no answer may be shown: the role is not approved or has no critical requirement. */
export function decideReadiness(i: ReadinessInput): { status: ReadinessStatus; blocker: "coverage" | "shortfall" | "prerequisite" | "pending_review" | "unknown" | null } | null {
  if (!i.role_approved || !i.requirements.length) return null;
  if (!i.coverage_complete) return { status: "cannot_determine", blocker: "coverage" };
  if (i.requirements.some(r => r.status === "shortfall")) return { status: "not_yet_demonstrated", blocker: "shortfall" };
  if (i.prerequisites.some(p => p.state === "not_met")) return { status: "not_yet_demonstrated", blocker: "prerequisite" };
  if (i.requirements.some(r => r.status !== "met")) return { status: "cannot_determine", blocker: "unknown" };
  if (i.prerequisites.some(p => p.state === "unknown")) return { status: "cannot_determine", blocker: "prerequisite" };
  if (i.requirements.some(r => r.pending.some(e => e.direction === "contrary"))) return { status: "cannot_determine", blocker: "pending_review" };
  return { status: "ready_now", blocker: null };
}

const CONTEXT = ["P028", "P042", "P049", "P050", "P051", "P058"]; // may rest on a verified context record instead of an opportunity
export interface PatternEvent { signal_id: string; event_id: string; observed_date: string; review_state: string; source_ref: string; attribution: string; context_verified?: boolean }
/** The pattern rule exactly as in the client's reference (ENG-07, verify.py). Tested against all 213 supplied cases. */
export function patternState(p: PatternDef, scope: number, opportunity: "yes" | "no" | "unknown", conflict: boolean, list: PatternEvent[]): Pattern["state"] {
  if (scope < p.expected_scope_min || scope > p.expected_scope_max) return "out_of_scope"; if (conflict) return "needs_review";
  let use = list, chance = opportunity;
  if (CONTEXT.includes(p.pattern_id) && chance !== "yes") { const direct = list.filter(e => e.context_verified === true); if (direct.length) { if (list.some(e => p.counter_signal_ids.includes(e.signal_id) && e.review_state === "accepted")) return "needs_review"; use = direct; chance = "yes" } }
  if (chance === "no") return "no_opportunity"; if (chance !== "yes") return "insufficient";
  const valid = use.filter(e => e.observed_date && e.event_id && e.source_ref && e.attribution === "confirmed" && e.review_state === "accepted"), support = valid.filter(e => p.required_signal_ids.includes(e.signal_id));
  if (!support.length) return "insufficient";
  const dates = new Map<string, string>(); for (const e of support) { if (dates.has(e.event_id) && dates.get(e.event_id) !== e.observed_date) return "needs_review"; dates.set(e.event_id, e.observed_date) }
  if (valid.some(e => p.counter_signal_ids.includes(e.signal_id))) return "needs_review";
  if (!p.required_signal_ids.every(s => support.some(e => e.signal_id === s)) || dates.size < p.min_distinct_events || uniq([...dates.values()]).length < p.min_distinct_dates) return "signal_only";
  return p.direction === "context" ? "supported_context" : "supported_candidate";
}
export function assessPattern(p: PatternDef, know: Pick<Knowledge, "guidance">, all: Evidence[], scope: number): Pattern {
  const mine = [...p.required_signal_ids, ...p.counter_signal_ids], tagged = all.filter(e => e.signal_ids?.some(s => mine.includes(s))), ok = tagged.filter(e => e.review_state === "accepted" && e.quality !== "insufficient"), fair = ok.filter(e => !blocked(e));
  const isCounter = (e: Evidence) => !!e.signal_ids?.some(s => p.counter_signal_ids.includes(s)), support = fair.filter(e => !isCounter(e) && e.had_authority === true && e.had_opportunity === true), counter = fair.filter(isCounter);
  const chance = support.length ? "yes" : ok.length && ok.every(blocked) ? "no" : "unknown";
  const list = [...support, ...counter].flatMap(e => (e.signal_ids ?? []).filter(s => mine.includes(s)).map(signal_id => ({ signal_id, event_id: e.possible_same_event_id ?? e.event_id, observed_date: e.event_date, review_state: e.review_state, source_ref: e.source.conversation_id, attribution: "confirmed" })));
  const g = know.guidance.get(p.pattern_id);
  return { pattern_id: p.pattern_id, title: p.title, state: patternState(p, scope, chance, tagged.some(e => e.review_state === "conflict"), list), explanation: g ? `${g.interpretation}. If it continues: ${g.conditional_failure}.` : p.title, support_refs: support.map(e => e.id), counter_refs: counter.map(e => e.id) };
}
