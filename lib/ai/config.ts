// PLACEHOLDER values taken from the FRS. The client's CFG and ENG rules replace them after the Master RAG import.
import type { Evidence } from "../types";
export interface RuleConfig { release_id: string; min_events: number; min_dates: number; max_questions: number; same_event_days: number; same_event_overlap: number }
export const defaultConfig: RuleConfig = { release_id: "placeholder-1", min_events: 2, min_dates: 2, max_questions: 2, same_event_days: 1, same_event_overlap: 0.3 };

export interface Signal { competency_id: string; direction: Evidence["direction"] }
export interface PatternDef { pattern_id: string; placeholder: boolean; explanation: string; signals: Signal[]; counter_signals: Signal[] }
// The FRS names P001 and P002 but does not define them. These only prove that the checker works.
export const placeholderPatterns: PatternDef[] = [
  { pattern_id: "P001", placeholder: true, explanation: "PLACEHOLDER: repeated contrary evidence on E07", signals: [{ competency_id: "E07", direction: "contrary" }], counter_signals: [{ competency_id: "E07", direction: "supporting" }] },
  { pattern_id: "P002", placeholder: true, explanation: "PLACEHOLDER: repeated supporting evidence on O02", signals: [{ competency_id: "O02", direction: "supporting" }], counter_signals: [{ competency_id: "O02", direction: "contrary" }] },
];
