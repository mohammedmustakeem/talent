import type { AiUsage, Conversation, Employee, Evidence, KnowledgeRelease, Profile, Role, RoleRow, User } from "./types";
// All people and companies here are made up. Demo only: never use this login in production.
export const DEMO_PASSWORD = "demo1234";
const A = { tenant_id: "ten_a", tenant_name: "Northfield Services" }, B = { tenant_id: "ten_b", tenant_name: "Bluepeak Logistics" };
export const users: User[] = [
  { id: "u1", ...A, employee_id: "emp_14", name: "Asha Verma", email: "employee@demo.test", role: "employee" },
  { id: "u2", ...A, employee_id: "emp_10", name: "Rohan Mehta", email: "manager@demo.test", role: "manager" },
  { id: "u3", ...A, employee_id: "emp_02", name: "Meera Iyer", email: "hr@demo.test", role: "hr" },
  { id: "u4", ...A, employee_id: null, name: "Demo Admin", email: "admin@demo.test", role: "admin" },
  { id: "u5", ...B, employee_id: "emp_51", name: "Kabir Nair", email: "hr-b@demo.test", role: "hr" },
];
const e = (id: string, name: string, manager_id: string | null, role_id: string, tenant_id = "ten_a", location = "Pune"): Employee => ({ id, tenant_id, name, manager_id, role_id, location });
export const employees: Employee[] = [
  e("emp_01", "Vikram Rao", null, "role_rsl"), e("emp_02", "Meera Iyer", "emp_01", "role_hr"), e("emp_10", "Rohan Mehta", "emp_01", "role_rsl"),
  e("emp_14", "Asha Verma", "emp_10", "role_stm"), e("emp_15", "Farhan Ali", "emp_10", "role_stm"),
  e("emp_20", "Neha Singh", "emp_14", "role_lead"), e("emp_21", "Imran Khan", "emp_14", "role_lead"), e("emp_22", "Divya Joshi", "emp_15", "role_lead"),
  e("emp_50", "Leela Menon", null, "role_b1", "ten_b", "Kochi"), e("emp_51", "Kabir Nair", "emp_50", "role_b1", "ten_b", "Kochi"), e("emp_52", "Tara Das", "emp_50", "role_b1", "ten_b", "Kochi"),
];
// 48 rows: 12 per CORE pillar. Only O02, R02 and E07 have wording from the FRS; the rest wait for the client's file.
const known: Record<string, string> = { O02: "Leads managers who anticipate service failures", R02: "Redesigns a cross-team handoff", E07: "Develops managers who delegate decisions to others" };
export const rows = (critical: string[], level: RoleRow["expected_level"]): RoleRow[] =>
  ["C", "O", "R", "E"].flatMap(p => Array.from({ length: 12 }, (_, i) => {
    const id = p + String(i + 1).padStart(2, "0");
    return { competency_id: id, title: known[id] ?? `Placeholder competency ${id}`, relevance: critical.includes(id) ? "critical" : "supporting", expected_level: level, expected_consistency: 3 } as RoleRow;
  }));
const r = (id: string, title: string, fn: string, level: RoleRow["expected_level"], critical: string[], status: Role["status"] = "approved", tenant_id = "ten_a"): Role => ({ id, tenant_id, title, function: fn, level, version: 1, status, rows: rows(critical, level) });
export const roles: Role[] = [
  r("role_stm", "Service Team Manager", "Operations", "L2", ["O02"]),
  r("role_rsl", "Regional Service Lead", "Operations", "L3", ["O02", "R02", "E07"]),      // next role
  r("role_wfp", "Workforce Planning Lead", "HR", "L3", ["C03", "R02", "O05"]),             // sideways role
  r("role_lead", "Team Lead", "Operations", "L1", ["O02"]),
  r("role_hr", "HR Head", "HR", "L3", ["E07"]),
  r("role_new", "Service Quality Lead", "Operations", "L3", [], "provisional"),            // for testing Approve
  r("role_b1", "Depot Manager", "Logistics", "L2", ["O02"], "approved", "ten_b"),
];
const managerNote = "On 6 May and 10 July two team leads each spotted the last safe replacement date using the process Asha introduced. Both deliveries were accepted on time. On 22 May and 19 July Asha changed who verifies completion, and reopened cases fell in both workflows.";
const ownNote = "On 12 June I asked both managers to clear every exception with me first. One request waited beyond the backup window. On 15 August I gave the same instruction again and another request waited.";
export const conversations: Conversation[] = [
  { id: "conv_01", tenant_id: "ten_a", employee_id: "emp_14", author_user_id: "u2", author_role: "manager", date: "2026-08-20", type: "quarterly", text: managerNote, status: "submitted" },
  { id: "conv_02", tenant_id: "ten_a", employee_id: "emp_14", author_user_id: "u1", author_role: "employee", date: "2026-08-21", type: "one_to_one", text: ownNote, status: "submitted" },
];
const ev = (n: number, conv: Conversation, date: string, comp: string, direction: Evidence["direction"], excerpt: string, action: string, outcome: string, rationale: string, state: Evidence["review_state"] = "accepted"): Evidence => {
  const s = conv.text.indexOf(excerpt); if (s < 0) throw new Error("Bad excerpt: " + excerpt);
  return { id: `ev_0${n}`, version: 1, event_id: `event_0${n}`, possible_same_event_id: null, event_date: date, action, outcome, excerpt, excerpt_start: s, excerpt_end: s + excerpt.length,
    source: { author_role: conv.author_role, conversation_id: conv.id }, competency_id: comp, observed_level: "L3", direction, had_authority: true, had_opportunity: true, quality: "moderate", rationale, review_state: state };
};
const [c1, c2] = conversations;
const s1 = "two team leads each spotted the last safe replacement date using the process Asha introduced", s2 = "Asha changed who verifies completion";
export const evidence: Evidence[] = [
  ev(1, c1, "2026-05-06", "O02", "supporting", s1, "A team lead spotted the last safe replacement date using Asha's process", "Delivery accepted on time", "The lead anticipated the problem without Asha stepping in."),
  ev(2, c1, "2026-07-10", "O02", "supporting", s1, "A second team lead did the same on a separate disruption", "Delivery accepted on time", "Shows the practice repeated with a different lead."),
  ev(3, c1, "2026-05-22", "R02", "supporting", s2, "Changed who verifies completion in the first workflow", "Reopened cases fell from 6 to 2 in a sample of 40", "The receiving team now tests work before closure."),
  ev(4, c1, "2026-07-19", "R02", "supporting", s2, "Changed who verifies completion in a second workflow", "Reopened cases fell from 5 to 1 in a sample of 40", "Same change worked in a separate workflow."),
  ev(5, c2, "2026-06-12", "E07", "contrary", "I asked both managers to clear every exception with me first", "Told both managers to bring every routine exception back for approval", "One request waited beyond the backup window", "Routine decisions were kept instead of handed over."),
  ev(6, c2, "2026-08-15", "E07", "contrary", "I gave the same instruction again and another request waited", "Repeated the same instruction on a later occasion", "Another request waited", "Second separate occasion of the same behaviour."),
];
const req = (id: string, status: Profile["requirements"][0]["status"], actual: string | null, diff: string | null, sup: string[], con: string[]) => ({ competency_id: id, title: known[id] ?? `Placeholder competency ${id}`, expected_level: "L3" as const, expected_consistency: 3, status, actual, remaining_difference: diff, supporting_evidence_ids: sup, contrary_evidence_ids: con, rule_ids: ["ENG-13"] });
const stm = { id: "role_stm", version: 1, title: "Service Team Manager", level: "L2" as const };
const asha = { id: "emp_14", name: "Asha Verma" };
export const profileV1: Profile = {
  snapshot_id: "snap_01", version: 1, created_at: "2026-08-25T10:00:00Z", result_state: "provisional", knowledge_release_id: "placeholder-1", change_reason: null,
  employee: asha, current_role: stm, target_role: { id: "role_rsl", version: 1, title: "Regional Service Lead", level: "L3" }, target_role_approved: true,
  readiness: { status: "not_yet_demonstrated", critical_met: 2, critical_total: 3, prerequisites_met: 1, prerequisites_total: 1,
    main_reason: "When an exception arrives, both managers still stop and wait for you.",
    already_demonstrated: ["Your team leads spot delays early using your process", "You changed how teams verify that work is complete"],
    what_would_change_this: "Both managers coach independent decisions on separate occasions, with acceptable quality." },
  requirements: [
    req("O02", "met", "Two team leads spotted the last safe date on separate disruptions.", null, ["ev_01", "ev_02"], []),
    req("R02", "met", "Changed who verifies completion in two workflows.", null, ["ev_03", "ev_04"], []),
    req("E07", "shortfall", "Asked both managers to clear every routine exception first.", "Managers do not yet decide routine cases themselves.", [], ["ev_05", "ev_06"]) ],
  evidence, patterns: [{ pattern_id: "P001", state: "supported_candidate", explanation: "PLACEHOLDER pattern. The real definition comes from the client's file.", support_refs: ["ev_05", "ev_06"], counter_refs: [] }], employee_interest: "interested",
  next_action: { id: "act_01", version: 1, text: "At the next service review, agree one routine decision each lead can pass to a team member.", owner: "Asha Verma", sponsor: "Rohan Mehta", review_date: "2027-01-31", proof: "Waiting time, correct escalation and rework in existing logs" },
  panel_notes: "HR ONLY: discuss regional coverage at the next panel.",
};
// The same person after a correction: policy required the approval, so the gap is withdrawn.
export const profileV2: Profile = {
  ...profileV1, snapshot_id: "snap_02", version: 2, result_state: "provisional", change_reason: "Correction accepted: company policy required personal approval of every exception.",
  readiness: { ...profileV1.readiness!, status: "cannot_determine", main_reason: "Company policy required your approval, so you have not had a fair chance to delegate these decisions.", what_would_change_this: "The policy owner allows routine decisions to be handed over, and both managers then decide on separate occasions." },
  requirements: [profileV1.requirements[0], profileV1.requirements[1], req("E07", "no_opportunity", "Policy required personal approval of every exception.", "A fair chance to delegate is needed first.", [], [])],
  evidence: evidence.map(x => ["ev_05", "ev_06"].includes(x.id) ? { ...x, version: 2, had_authority: false, had_opportunity: false } : x),
  patterns: [{ ...profileV1.patterns[0], state: "no_opportunity", support_refs: [] }],
  next_action: { ...profileV1.next_action!, version: 2, text: "Ask the policy owner to confirm which routine decisions can be handed over.", owner: "Rohan Mehta", sponsor: "Policy owner" },
};
export const sidewaysProfile: Profile = {
  ...profileV1, snapshot_id: "snap_10", target_role: { id: "role_wfp", version: 1, title: "Workforce Planning Lead", level: "L3" },
  readiness: { status: "cannot_determine", critical_met: 1, critical_total: 3, prerequisites_met: 0, prerequisites_total: 1, main_reason: "There is no evidence yet of forecasting staffing cost.", already_demonstrated: ["You changed how teams verify that work is complete"], what_would_change_this: "Prepare a staffing forecast for one unit and compare it with actual hours and cost." },
  requirements: [req("C03", "insufficient_evidence", null, "No example of this work yet.", [], []), profileV1.requirements[1], req("O05", "insufficient_evidence", null, "No example of this work yet.", [], [])],
  evidence: evidence.filter(x => x.competency_id === "R02"), patterns: [], employee_interest: "undecided",
  next_action: { id: "act_10", version: 1, text: "Prepare a staffing forecast for one unit alongside Finance.", owner: "Asha Verma", sponsor: "To be confirmed", review_date: "2027-02-28", proof: "Predicted hours against actual hours and cost" }, panel_notes: null,
};
export const releases: KnowledgeRelease[] = [
  { id: "placeholder-1", status: "active", imported: 48, rejected: 0, errors: [], loaded_at: "2026-12-26T04:00:00Z" },
  { id: "placeholder-2", status: "staged", imported: 47, rejected: 1, errors: ["Anchor E07-L5: level L5 does not exist"], loaded_at: "2026-12-26T05:00:00Z" },
];
export const aiUsage: AiUsage[] = [
  { id: "ai_1", at: "2026-12-26T05:10:00Z", task: "evidence_extraction", model: "demo-model", input_tokens: 2100, output_tokens: 640, cost_usd: 0.012, latency_ms: 6400, ok: true },
  { id: "ai_2", at: "2026-12-26T05:20:00Z", task: "evidence_extraction", model: "demo-model", input_tokens: 1900, output_tokens: 0, cost_usd: 0.004, latency_ms: 30000, ok: false },
];
