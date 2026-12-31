// Shared shapes for screens, APIs and AI. Do not change without telling the AI side.
export type UserRole = "employee" | "manager" | "hr" | "admin";
export type ReadinessStatus = "ready_now" | "not_yet_demonstrated" | "cannot_determine";
export type RequirementStatus = "met" | "shortfall" | "insufficient_evidence" | "no_opportunity" | "disputed";
export type ReviewState = "proposed" | "accepted" | "rejected" | "conflict" | "clarification";
export type Quality = "insufficient" | "limited" | "moderate" | "strong";
export type ResultState = "provisional" | "approved" | "rejected" | "deferred";
export type Level = "L1" | "L2" | "L3" | "L4";
export type Interest = "interested" | "not_now" | "undecided" | null;

export interface User { id: string; tenant_id: string; tenant_name: string; employee_id: string | null; name: string; email: string; role: UserRole }
export interface Employee { id: string; tenant_id: string; name: string; manager_id: string | null; role_id: string; location: string }
export interface RoleRow { competency_id: string; title: string; relevance: "critical" | "supporting" | "not_applicable"; expected_level: Level; expected_consistency: 1 | 2 | 3 | 4 }
export interface Role { id: string; tenant_id: string; title: string; function: string; level: Level; version: number; status: "provisional" | "approved"; rows: RoleRow[]; next_role_id?: string | null }
export interface ImportError { row: number; field: string; reason: string }
export interface ImportResult { total: number; errors: ImportError[]; created: number; updated: number; committed: boolean }
export type NoteType = "one_to_one" | "monthly" | "quarterly" | "project" | "other";
export interface NoteInput { id?: string; employee_id: string; date: string; type: NoteType; text: string }
export interface Conversation { id: string; tenant_id: string; employee_id: string; author_user_id: string; author_role: UserRole; date: string; type: NoteType; text: string; status: "draft" | "submitted" }
export interface Job { id: string; conversation_id: string; status: "queued" | "running" | "done" | "failed"; error: string | null }
export interface Evidence {
  id: string; version: number; event_id: string; possible_same_event_id: string | null; event_date: string;
  action: string; outcome: string | null; excerpt: string; excerpt_start: number; excerpt_end: number;
  source: { author_role: UserRole; conversation_id: string };
  competency_id: string; observed_level: Level | null; direction: "supporting" | "contrary";
  had_authority: boolean | null; had_opportunity: boolean | null; quality: Quality; rationale: string; review_state: ReviewState;
  behaviour_id?: string | null; behaviour_text?: string | null; // the exact Master RAG behaviour, proposed by the AI and confirmed by the reviewer
  signal_ids?: string[];
}
export interface Question { id: string; text: string; can_skip: true }
export interface EvidenceResponse {
  conversation_id: string; evidence: Evidence[]; questions: Question[];
  answers?: { question: string; answer: string }[]; // what the author answered; the reviewer should see it
  unread?: boolean; // the AI could not read this note: a manager or HR can record the evidence by hand
}
export interface ManualEvidence { excerpt: string; event_date: string; action: string; outcome: string | null; competency_id: string; direction: Evidence["direction"]; observed_level: Level | null; had_authority: boolean | null; had_opportunity: boolean | null; quality: Quality }
export interface ReviewInput { decision: "accept" | "edit" | "reject" | "conflict" | "clarify"; expected_version: number; changes?: Partial<Pick<Evidence, "action" | "outcome" | "competency_id" | "observed_level" | "direction" | "had_authority" | "had_opportunity" | "behaviour_id">>; same_event?: boolean }
export interface Requirement {
  competency_id: string; title: string; expected_level: Level; expected_consistency: number; status: RequirementStatus;
  actual: string | null; remaining_difference: string | null; supporting_evidence_ids: string[]; contrary_evidence_ids: string[]; rule_ids: string[];
}
export interface Action { id: string; version: number; text: string; owner: string; sponsor: string; review_date: string; proof: string }
export interface RoleRef { id: string; version: number; title: string; level: Level }
export interface Pattern { pattern_id: string; state: "insufficient" | "signal_only" | "supported_candidate" | "supported_context" | "needs_review" | "no_opportunity" | "out_of_scope"; title?: string; explanation: string; support_refs: string[]; counter_refs: string[] }
export interface Profile {
  snapshot_id: string; version: number; created_at: string; result_state: ResultState; knowledge_release_id: string; change_reason: string | null;
  employee: { id: string; name: string }; current_role: RoleRef; target_role: RoleRef; target_role_approved: boolean;
  // null when the target role is not approved: show "Provisional role, no answer yet"
  readiness: null | { status: ReadinessStatus; critical_met: number; critical_total: number; prerequisites_met: number; prerequisites_total: number; main_reason: string; already_demonstrated: string[]; what_would_change_this: string };
  requirements: Requirement[]; evidence: Evidence[]; patterns: Pattern[]; employee_interest: Interest; interest_shared?: boolean; next_action: Action | null; suggested_action?: string | null; // a first step for a role the person only explores; never saved
 
  panel_notes?: string | null; // present for HR only
}
export type CompanyRuleType = "min_events" | "min_behaviours" | "min_quality" | "needs_outcome" | "manual" | "setting";
/** A company's own rule on top of the TalentOS rules. role_id or competency_id null = all. */
export interface CompanyRule { id: string; title: string; type: CompanyRuleType; role_id: string | null; competency_id: string | null; config_id: string | null; value: string | null; reason: string; status: "draft" | "approved" | "retired"; created_at: string; approved_at: string | null }
export type CompanyRuleInput = Pick<CompanyRule, "title" | "type" | "role_id" | "competency_id" | "config_id" | "value" | "reason">;
export type Audience = "employee" | "manager" | "chro";
export interface Report {
  audience: Audience; person: string; role: string; target_role: string | null; as_of: string; snapshot_id: string; version: number; knowledge_release_id: string; review_state: ResultState;
  sections: { heading: string; lines: { text: string; evidence_ids?: string[] }[] }[];
}
export interface Correction { id: string; employee_id: string; competency_id: string; text: string; status: "open" | "accepted" | "rejected"; created_at: string }
export interface DecisionInput { employee_id: string; snapshot_id: string; expected_version: number; decision: "approve" | "revise" | "reject" | "defer"; reason: string }
export interface KnowledgeRelease { id: string; status: "staged" | "active" | "previous"; imported: number; rejected: number; errors: string[]; loaded_at: string; production_enabled?: boolean; report?: { table: string; received: number; accepted: number; quarantined: number; rejected: number }[] | null }
export interface Coverage { release: string; competencies: number; anchors: number; behaviours: number; libraries: { name: string; skills: string[] }[]; patterns_running: { id: string; title: string }[]; patterns_waiting: { id: string; title: string }[] }
export interface AiUsage { id: string; at: string; task: string; model: string; input_tokens: number; output_tokens: number; cost_usd: number; latency_ms: number; ok: boolean }
export interface AuditEvent { id: string; at: string; actor: string; action: string; target: string }
export interface Home { people: Employee[]; notes_to_review: Conversation[]; roles_to_approve: { id: string; title: string }[]; open_corrections: Correction[]; my_notes: Conversation[] }
export class ApiError extends Error { constructor(public status: number, message: string) { super(message) } }
