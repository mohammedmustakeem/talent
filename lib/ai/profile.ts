// Turns reviewed evidence into the readiness answer. Text is filled from reviewed facts, so nothing is invented.
import type { Action, CompanyRule, Evidence, Interest, Profile, Requirement, Role } from "../types";
import { rulesFor } from "./company-rules";
import { defaultConfig, ENABLED_PATTERNS, type RuleConfig } from "./config";
import type { Knowledge } from "./knowledge";
import { assessPattern, assessRequirement, decideReadiness, type Prerequisite, type RequirementResult } from "./rules";

export interface ProfileInput {
  snapshot_id: string; now: string; employee: { id: string; name: string }; current_role: Role; target_role: Role; evidence: Evidence[]; prerequisites: Prerequisite[]; know: Knowledge; rules?: CompanyRule[];
  coverage_complete: boolean; interest: Interest; next_action: Action | null; panel_notes: string | null; previous: Profile | null; change_reason: string | null; config?: RuleConfig;
}
const actions = (list: Evidence[]) => [...new Map(list.map(e => [e.event_id, `${e.event_date}: ${e.action}`])).values()].join("; ") || null;
const missing = (r: RequirementResult): string | null => ({
  met: null, shortfall: "This was not done at the required standard, although there was a fair chance to do it.", no_opportunity: "A fair chance to do this work is needed first.",
  disputed: "Accounts of this work do not agree. A reviewer must resolve this.",
  insufficient_evidence: r.pending.length ? "Evidence is waiting for review." : r.open_rules.length ? `Your company also asks for: ${r.open_rules.map(x => x.title).join("; ")}.` : r.early_signal ? "This is an early sign only. More separate examples are needed." : "No example of this work yet.",
}[r.status]);

const withStandard = (gap: string | null, standard: string | undefined) => (gap && standard ? `${gap} Expected: ${standard.replace(/\.$/, "")}.` : gap);

/** Always returns a NEW version. Never edit an old one. */
export function buildProfile(i: ProfileInput): Profile {
  const cfg = i.config ?? defaultConfig, ref = (r: Role) => ({ id: r.id, version: r.version, title: r.title, level: r.level });
  const cutoff = cfg.lookback_days === null ? "" : new Date(Date.parse(i.now) - cfg.lookback_days * 864e5).toISOString().slice(0, 10), evidence = i.evidence.filter(e => e.event_date >= cutoff);
  const rows = i.target_role.rows.filter(r => r.relevance === "critical"), results = rows.map(r => assessRequirement(r, evidence, cfg, rulesFor(i.rules ?? [], i.target_role.id, r.competency_id))), approved = i.target_role.status === "approved";
  const decision = decideReadiness({ role_approved: approved, requirements: results, prerequisites: i.prerequisites, coverage_complete: i.coverage_complete });
  const requirements: Requirement[] = results.map((r, n) => ({
    competency_id: r.competency_id, title: rows[n].title, expected_level: rows[n].expected_level, expected_consistency: rows[n].expected_consistency, status: r.status,
    actual: actions(r.status === "no_opportunity" ? r.blocked : [...r.supporting, ...r.contrary]), remaining_difference: withStandard(missing(r), i.know.anchors.get(`${r.competency_id}-${rows[n].expected_level}`)),
    supporting_evidence_ids: r.supporting.map(e => e.id), contrary_evidence_ids: r.contrary.map(e => e.id), rule_ids: r.rule_ids,
  }));
  const find = (s: Requirement["status"]) => requirements.find(r => r.status === s), pre = i.prerequisites.find(p => p.state !== "met");
  const open = find("shortfall") ?? find("disputed") ?? find("no_opportunity") ?? find("insufficient_evidence");
  const [reason, change] = !decision ? ["", ""]
    : decision.blocker === "coverage" ? ["Incomplete coverage: some evidence has not been processed yet.", "Process the remaining evidence."]
    : decision.blocker === "pending_review" ? ["Contrary evidence is waiting for review.", "Review the waiting evidence."]
    : decision.blocker === "prerequisite" ? [`${pre!.title}: ${pre!.state === "not_met" ? "not met" : "not verified yet"}.`, `Verify ${pre!.title}.`]
    : decision.status === "ready_now" ? ["Every critical requirement is met. A person must still approve this.", "New contrary evidence or a changed role."]
    : [`${open!.title}: ${open!.remaining_difference}`, open!.status === "no_opportunity" ? `Get a fair chance to do this work, then show it on ${cfg.min_events} separate occasions.` : open!.status === "disputed" ? "Resolve the conflicting accounts." : `Show this work on ${cfg.min_events} separate occasions at ${open!.expected_level}.`];
  return {
    snapshot_id: i.snapshot_id, version: (i.previous?.version ?? 0) + 1, created_at: i.now, result_state: "provisional", knowledge_release_id: cfg.release_id, change_reason: i.change_reason,
    employee: i.employee, current_role: ref(i.current_role), target_role: ref(i.target_role), target_role_approved: approved,
    readiness: decision && { status: decision.status, critical_met: requirements.filter(r => r.status === "met").length, critical_total: requirements.length, prerequisites_met: i.prerequisites.filter(p => p.state === "met").length, prerequisites_total: i.prerequisites.length,
      main_reason: reason, already_demonstrated: requirements.filter(r => r.status === "met").map(r => r.title), what_would_change_this: change },
    requirements, evidence: evidence.map(e => ({ ...e, behaviour_text: e.behaviour_id ? i.know.behaviours.get(e.behaviour_id)?.observable ?? null : null })).filter(e => e.review_state !== "rejected" && rows.some(r => r.competency_id === e.competency_id)), patterns: i.know.patterns.filter(p => ENABLED_PATTERNS.includes(p.pattern_id)).map(p => assessPattern(p, i.know, evidence, Number(i.target_role.level[1]))).filter(p => !["insufficient", "out_of_scope"].includes(p.state)),
    employee_interest: i.interest, next_action: i.next_action, panel_notes: i.panel_notes,
  };
}

/** What changed between two versions, for the before and after view. */
export function compareProfiles(before: Profile, after: Profile) {
  return {
    readiness: before.readiness?.status === after.readiness?.status ? null : { before: before.readiness?.status ?? null, after: after.readiness?.status ?? null }, reason: after.change_reason,
    requirements: after.requirements.flatMap(a => { const b = before.requirements.find(x => x.competency_id === a.competency_id); return b?.status === a.status ? [] : [{ competency_id: a.competency_id, title: a.title, before: b?.status ?? null, after: a.status }] }),
  };
}
