export interface RuleConfig { release_id: string; min_events: number; min_dates: number; max_questions: number; same_event_days: number; same_event_overlap: number; lookback_days: number | null }
/** Used until a release is loaded, and for the two values that the Master RAG does not name (same_event_*). */
export const defaultConfig: RuleConfig = { release_id: "none", min_events: 2, min_dates: 2, max_questions: 2, same_event_days: 1, same_event_overlap: 0.3, lookback_days: null };
/** Patterns this release may report. Schedule G asks for P001 and P002 in 1A; the others are loaded but switched off. */
export const ENABLED_PATTERNS = ["P001", "P002"];
