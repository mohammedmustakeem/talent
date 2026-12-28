// Readiness is decided here by plain code. No AI call. Sources: FRS NR-03 to NR-06, FR-20, FR-34, 12.3.
import type { Evidence, Pattern, ReadinessStatus, RequirementStatus, RoleRow } from "../types";
import { defaultConfig, type PatternDef, type RuleConfig } from "./config";

const rank = (l: string | null) => (l ? Number(l[1]) : 0);
const uniq = <X,>(x: X[]) => [...new Set(x)];
// Two people describing one event share an event_id, so it counts once. While "Same event?" is not answered, it is treated as the same event.
const enough = (list: Evidence[], cfg: RuleConfig) => uniq(list.map(e => e.possible_same_event_id ?? e.event_id)).length >= cfg.min_events && uniq(list.map(e => e.event_date)).length >= cfg.min_dates;
const blocked = (e: Evidence) => e.had_authority === false || e.had_opportunity === false;
const contradicts = (list: Evidence[]) => uniq(list.map(e => e.event_id)).some(id => uniq(list.filter(e => e.event_id === id).map(e => e.direction)).length > 1);

export interface RequirementResult { competency_id: string; status: RequirementStatus; supporting: Evidence[]; contrary: Evidence[]; blocked: Evidence[]; pending: Evidence[]; early_signal: boolean }

export function assessRequirement(row: Pick<RoleRow, "competency_id" | "expected_level">, all: Evidence[], cfg: RuleConfig = defaultConfig): RequirementResult {
  const mine = all.filter(e => e.competency_id === row.competency_id), accepted = mine.filter(e => e.review_state === "accepted" && e.quality !== "insufficient");
  const fair = accepted.filter(e => !blocked(e)), unfair = accepted.filter(blocked);
  const supporting = fair.filter(e => e.direction === "supporting" && rank(e.observed_level) >= rank(row.expected_level));
  const contrary = fair.filter(e => e.direction === "contrary");
  // A shortfall needs proof that the person really had the authority and the chance. Unknown is not proof.
  const proven = contrary.filter(e => e.had_authority === true && e.had_opportunity === true);
  const lastContrary = contrary.map(e => e.event_date).sort().at(-1) ?? "";
  const sinceContrary = supporting.filter(e => e.event_date > lastContrary);
  const status: RequirementStatus =
    mine.some(e => e.review_state === "conflict") || contradicts(accepted) ? "disputed"
    : !fair.length && unfair.length ? "no_opportunity"
    : enough(sinceContrary, cfg) ? "met"
    : enough(proven, cfg) ? "shortfall"
    : "insufficient_evidence";
  return { competency_id: row.competency_id, status, supporting, contrary, blocked: unfair, pending: mine.filter(e => ["proposed", "clarification"].includes(e.review_state)), early_signal: status === "insufficient_evidence" && fair.length > 0 };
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

export function assessPattern(def: PatternDef, all: Evidence[], cfg: RuleConfig = defaultConfig): Pattern {
  const hit = (s: PatternDef["signals"]) => all.filter(e => s.some(x => x.competency_id === e.competency_id && x.direction === e.direction));
  const usable = (e: Evidence) => e.review_state === "accepted" && e.quality !== "insufficient";
  const signals = hit(def.signals).filter(usable), fair = signals.filter(e => e.had_authority === true && e.had_opportunity === true);
  const counter = hit(def.counter_signals).filter(e => usable(e) && !blocked(e)), disputed = hit(def.signals).some(e => e.review_state === "conflict");
  const everySignal = def.signals.length > 0 && def.signals.every(s => fair.some(e => e.competency_id === s.competency_id && e.direction === s.direction));
  const state: Pattern["state"] = disputed || (fair.length && counter.length) ? "needs_review" : signals.length && signals.every(blocked) ? "no_opportunity" : !fair.length ? "insufficient" : everySignal && enough(fair, cfg) ? "supported_candidate" : "signal_only";
  return { pattern_id: def.pattern_id, state, explanation: def.explanation, support_refs: fair.map(e => e.id), counter_refs: counter.map(e => e.id) };
}
