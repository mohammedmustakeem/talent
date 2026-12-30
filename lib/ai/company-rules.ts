// A company's own rules, on top of the TalentOS rules. They can only make the check STRICTER. They never change or relax the Master RAG.
import type { CompanyRule, Quality } from "../types";
import type { RuleConfig } from "./config";

/** Master RAG settings that a company may change in this release, with the allowed range. */
export const SETTINGS: Record<string, { label: string; min: number; max: number }> = {
  "CFG-01": { label: "Minimum number of separate events", min: 2, max: 10 }, "CFG-02": { label: "Minimum number of different dates", min: 2, max: 10 },
  "CFG-05": { label: "Use only evidence from the last ... days", min: 30, max: 3650 }, "CFG-07": { label: "Most questions per note", min: 0, max: 2 },
};
export const QUALITY_ORDER: Quality[] = ["insufficient", "limited", "moderate", "strong"];
type Input = Pick<CompanyRule, "title" | "type" | "role_id" | "competency_id" | "config_id" | "value" | "reason">;

/** Returns what is wrong, or null. */
export function ruleProblem(r: Input): string | null {
  if (!r.title?.trim()) return "Give the rule a name"; if (!r.reason?.trim()) return "Say why the company needs this rule";
  const n = Number(r.value), whole = (min: number, max: number) => r.value !== null && r.value !== "" && Number.isInteger(n) && n >= min && n <= max;
  switch (r.type) {
    case "min_events": return whole(3, 10) ? null : "Choose a number from 3 to 10. TalentOS already asks for 2";
    case "min_behaviours": return whole(2, 10) ? null : "Choose a number from 2 to 10";
    case "min_quality": return ["moderate", "strong"].includes(String(r.value)) ? null : "Choose moderate or strong";
    case "needs_outcome": return null;
    case "manual": return r.role_id ? null : "Choose the role for a condition that a person checks";
    case "setting": { const s = SETTINGS[r.config_id ?? ""]; return !s ? "A company cannot change this setting in this release" : r.role_id || r.competency_id ? "A setting is for the whole company" : whole(s.min, s.max) ? null : `Choose a number from ${s.min} to ${s.max}` }
    default: return "Unknown kind of rule";
  }
}
export function companyConfig(base: RuleConfig, rules: CompanyRule[]): RuleConfig {
  const v = (id: string) => rules.filter(r => r.type === "setting" && r.config_id === id).map(r => Number(r.value));
  return { ...base, min_events: Math.max(base.min_events, ...v("CFG-01")), min_dates: Math.max(base.min_dates, ...v("CFG-02")), max_questions: Math.min(base.max_questions, ...v("CFG-07")), lookback_days: v("CFG-05").length ? Math.min(...v("CFG-05")) : base.lookback_days };
}
export const rulesFor = (rules: CompanyRule[], roleId: string, competencyId: string) => rules.filter(r => !["manual", "setting"].includes(r.type) && (!r.role_id || r.role_id === roleId) && (!r.competency_id || r.competency_id === competencyId));
export interface Shown { events: number; behaviours: number; quality: Quality; eventsWithOutcome: number; needed: number }
export function rulePasses(r: CompanyRule, s: Shown): boolean {
  switch (r.type) { case "min_events": return s.events >= Number(r.value); case "min_behaviours": return s.behaviours >= Number(r.value); case "min_quality": return QUALITY_ORDER.indexOf(s.quality) >= QUALITY_ORDER.indexOf(r.value as Quality); case "needs_outcome": return s.eventsWithOutcome >= s.needed; default: return true }
}
