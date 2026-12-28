// A pretend backend that runs in the browser. State survives refresh; call resetDemo() to start again.
import * as seed from "./mock-data";
import { ApiError } from "./types";
import type * as T from "./types";

const copy = <X,>(x: X): X => JSON.parse(JSON.stringify(x));
const fresh = () => copy({
  session: null as T.User | null, employees: seed.employees, roles: seed.roles, conversations: seed.conversations, evidence: seed.evidence,
  profiles: [seed.profileV1, seed.sidewaysProfile] as T.Profile[], corrections: [] as T.Correction[], jobs: [] as (T.Job & { started: number })[],
  questions: {} as Record<string, T.Question[]>, releases: seed.releases, usage: seed.aiUsage, audit: [] as T.AuditEvent[], n: 100,
});
const KEY = "talentos-demo";
let db = fresh();
try { const s = globalThis.localStorage?.getItem(KEY); if (s) db = JSON.parse(s) } catch { /* storage blocked: memory only */ }
const save = () => { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(db)) } catch { /* memory only */ } };
export const resetDemo = () => { db = fresh(); save() };

const wait = () => new Promise(r => setTimeout(r, 250));
const id = (p: string) => `${p}_${++db.n}`;
const fail = (s: number, m: string): never => { throw new ApiError(s, m) };
const me = (): T.User => db.session ?? fail(401, "Please log in");
const need = (...r: T.UserRole[]) => { const u = me(); if (!r.includes(u.role)) fail(403, "You do not have access to this"); return u };
const log = (action: string, target: string) => db.audit.unshift({ id: id("aud"), at: new Date().toISOString(), actor: me().name, action, target });
const canSee = (u: T.User, e: T.Employee) => e.tenant_id === u.tenant_id && (u.role === "hr" || (u.role !== "admin" && (e.id === u.employee_id || (u.role === "manager" && e.manager_id === u.employee_id))));
const person = (eid: string) => { const u = me(), e = db.employees.find(x => x.id === eid); return e && canSee(u, e) ? e : fail(404, "Employee not found") };
const latest = (eid: string, rid: string) => db.profiles.filter(p => p.employee.id === eid && p.target_role.id === rid).sort((a, b) => b.version - a.version)[0];
const role = (rid: string) => db.roles.find(r => r.id === rid && r.tenant_id === me().tenant_id) ?? fail(404, "Role not found");
const ref = (r: T.Role): T.RoleRef => ({ id: r.id, version: r.version, title: r.title, level: r.level });
const audience = (p: T.Profile): T.Profile => { const c = copy(p); if (me().role !== "hr") delete c.panel_notes; return c };
const visibleNote = (c: T.Conversation) => { const u = me(), e = db.employees.find(x => x.id === c.employee_id); return c.status === "draft" ? c.author_user_id === u.id : !!e && canSee(u, e) };
const done = async <X,>(x: X): Promise<X> => { save(); await wait(); return copy(x) };

export async function login(email: string, password: string): Promise<T.User> {
  const u = seed.users.find(x => x.email === email.trim().toLowerCase());
  if (!u || password !== seed.DEMO_PASSWORD) return fail(401, "Email or password is wrong");
  db.session = u; return done(u);
}
export async function logout() { db.session = null; return done(null) }
export async function getSession() { return done(db.session) }
export async function listEmployees() { const u = me(); return done(db.employees.filter(e => canSee(u, e))) }
export async function getHome(): Promise<T.Home> {
  const u = me(), notes = db.conversations.filter(visibleNote);
  return done({
    people: db.employees.filter(e => canSee(u, e)), my_notes: notes.filter(c => c.author_user_id === u.id),
    notes_to_review: ["manager", "hr"].includes(u.role) ? notes.filter(c => db.evidence.some(e => e.source.conversation_id === c.id && e.review_state === "proposed")) : [],
    roles_to_approve: u.role === "hr" ? db.roles.filter(r => r.tenant_id === u.tenant_id && r.status === "provisional").map(r => ({ id: r.id, title: r.title })) : [],
    open_corrections: db.corrections.filter(c => { const e = db.employees.find(x => x.id === c.employee_id); return c.status === "open" && !!e && canSee(u, e) }),
  });
}
// CSV columns: employee_id,name,manager_id,role_id,location (no commas inside values)
export async function importCsv(text: string, dryRun: boolean): Promise<T.ImportResult> {
  const u = need("hr"), lines = text.trim().split(/\r?\n/), head = "employee_id,name,manager_id,role_id,location";
  if (lines[0].trim() !== head) return fail(400, `First line must be: ${head}`);
  const rows = lines.slice(1).map((l, i) => { const [eid = "", name = "", mgr = "", rid = "", location = ""] = l.split(",").map(x => x.trim()); return { row: i + 2, eid, name, mgr, rid, location } });
  const errors: T.ImportError[] = [], seen = new Set<string>(), own = db.employees.filter(e => e.tenant_id === u.tenant_id);
  const boss = new Map(own.map(e => [e.id, e.manager_id ?? ""])); rows.forEach(r => boss.set(r.eid, r.mgr));
  for (const r of rows) {
    if (!r.eid) errors.push({ row: r.row, field: "employee_id", reason: "Employee ID is empty" });
    if (!r.name) errors.push({ row: r.row, field: "name", reason: "Name is empty" });
    if (seen.has(r.eid)) errors.push({ row: r.row, field: "employee_id", reason: `Duplicate employee ID ${r.eid}` }); seen.add(r.eid);
    if (r.mgr && !boss.has(r.mgr)) errors.push({ row: r.row, field: "manager_id", reason: `Manager ${r.mgr} does not exist` });
    if (!db.roles.some(x => x.id === r.rid && x.tenant_id === u.tenant_id)) errors.push({ row: r.row, field: "role_id", reason: `Role ${r.rid} does not exist` });
    const path = new Set<string>(); let at = r.eid;
    while (at && !path.has(at)) { path.add(at); at = boss.get(at) ?? "" }
    if (at && at === r.eid) errors.push({ row: r.row, field: "manager_id", reason: "Reporting loop" });
  }
  const isNew = rows.filter(r => !own.some(e => e.id === r.eid)).length, committed = !dryRun && !errors.length;
  if (committed) {
    for (const r of rows) {
      const next: T.Employee = { id: r.eid, tenant_id: u.tenant_id, name: r.name, manager_id: r.mgr || null, role_id: r.rid, location: r.location };
      const i = db.employees.findIndex(e => e.id === r.eid && e.tenant_id === u.tenant_id); if (i < 0) db.employees.push(next); else db.employees[i] = next;
    }
    log("import_employees", `${rows.length} rows`);
  }
  return done({ total: rows.length, errors, created: isNew, updated: rows.length - isNew, committed });
}
export async function listRoles() { const u = me(); return done(db.roles.filter(r => r.tenant_id === u.tenant_id)) }
export async function getRole(rid: string) { return done(role(rid)) }
export async function saveRole(rid: string, rows: T.RoleRow[]) {
  need("hr"); const r = role(rid); if (rows.length !== 48) fail(400, "A role needs exactly 48 rows");
  if (r.status === "approved") { r.version++; r.status = "provisional" }
  r.rows = copy(rows); log("save_role", r.title); return done(r);
}
export async function approveRole(rid: string) {
  need("hr"); const r = role(rid); if (!r.rows.some(x => x.relevance === "critical")) fail(400, "Mark at least one competency as critical");
  r.status = "approved"; log("approve_role", `${r.title} v${r.version}`); return done(r);
}
export async function saveDraft(n: T.NoteInput) {
  const u = need("employee", "manager", "hr"); person(n.employee_id);
  const old = n.id ? db.conversations.find(c => c.id === n.id && c.author_user_id === u.id) : undefined;
  if (n.id && !old) fail(404, "Note not found"); if (old?.status === "submitted") fail(409, "This note was already submitted");
  if (old) { Object.assign(old, n); return done(old) }
  const c: T.Conversation = { ...n, id: id("conv"), tenant_id: u.tenant_id, author_user_id: u.id, author_role: u.role, status: "draft" };
  db.conversations.push(c); return done(c);
}
// Calling this twice for one note returns the same job. Put the word FAIL in a note to test the Retry state.
export async function analyzeNote(conversationId: string): Promise<T.Job> {
  const c = db.conversations.find(x => x.id === conversationId && x.author_user_id === me().id) ?? fail(404, "Note not found");
  if (!c.text.trim()) fail(400, "Write a note first");
  const old = db.jobs.find(j => j.conversation_id === c.id && j.status !== "failed");
  if (old) return done(old);
  c.status = "submitted"; const j = { id: id("job"), conversation_id: c.id, status: "queued" as const, error: null, started: Date.now() };
  db.jobs.push(j); log("submit_note", c.id); return done(j);
}
export async function getJob(jobId: string): Promise<T.Job> {
  me(); const j = db.jobs.find(x => x.id === jobId) ?? fail(404, "Job not found"), c = db.conversations.find(x => x.id === j.conversation_id)!;
  if (!visibleNote(c)) fail(404, "Job not found");
  const ms = Date.now() - j.started;
  if (j.status !== "done" && j.status !== "failed") {
    if (ms < 800) j.status = "queued"; else if (ms < 2500) j.status = "running";
    else if (c.text.includes("FAIL")) { j.status = "failed"; j.error = "The AI could not read this note. Your note is saved." }
    else { j.status = "done"; mockExtract(c) }
  }
  return done(j);
}
function mockExtract(c: T.Conversation) { // first sentence becomes one evidence card
  const excerpt = (c.text.match(/[^.!?]+[.!?]?/)?.[0] ?? c.text).trim(), start = c.text.indexOf(excerpt);
  const same = db.evidence.find(e => e.event_date === c.date && db.conversations.find(x => x.id === e.source.conversation_id)?.employee_id === c.employee_id);
  db.evidence.push({ id: id("ev"), version: 1, event_id: id("event"), possible_same_event_id: same?.event_id ?? null, event_date: c.date, action: excerpt, outcome: null, excerpt, excerpt_start: start, excerpt_end: start + excerpt.length,
    source: { author_role: c.author_role, conversation_id: c.id }, competency_id: "E07", observed_level: "L3", direction: "supporting", had_authority: null, had_opportunity: null, quality: "limited", rationale: "Demo result. The real AI will explain its reason here.", review_state: "proposed" });
  db.questions[c.id] = [{ id: id("q"), text: "Did any policy require your personal approval?", can_skip: true }];
}
const note = (cid: string) => { const c = db.conversations.find(x => x.id === cid); return c && visibleNote(c) ? c : fail(404, "Note not found") };
export async function getConversation(cid: string) { return done(note(cid)) }
export async function getEvidence(cid: string): Promise<T.EvidenceResponse> { note(cid); return done({ conversation_id: cid, evidence: db.evidence.filter(e => e.source.conversation_id === cid), questions: db.questions[cid] ?? [] }) }
export async function answerQuestion(cid: string, questionId: string, _answer: string | null) { note(cid); db.questions[cid] = (db.questions[cid] ?? []).filter(q => q.id !== questionId); return done(null) }
export async function reviewEvidence(evidenceId: string, input: T.ReviewInput) {
  need("manager", "hr"); const e = db.evidence.find(x => x.id === evidenceId) ?? fail(404, "Evidence not found"); 
  if (note(e.source.conversation_id).employee_id === me().employee_id) fail(403, "You cannot review evidence about yourself");
  if (e.version !== input.expected_version) fail(409, "Someone changed this. Reload and try again.");
  if (input.decision === "edit") Object.assign(e, input.changes);
  if (input.same_event && e.possible_same_event_id) e.event_id = e.possible_same_event_id;
  if (input.same_event !== undefined) e.possible_same_event_id = null;
  e.review_state = ({ accept: "accepted", edit: "accepted", reject: "rejected", conflict: "conflict", clarify: "clarification" } as const)[input.decision];
  e.version++; log(`evidence_${input.decision}`, e.id); return done(e);
}
export async function getProfile(eid: string, targetRoleId: string): Promise<T.Profile> {
  const e = person(eid), target = role(targetRoleId), p = latest(eid, targetRoleId), ok = target.status === "approved";
  if (p) return done({ ...audience(p), target_role: ref(target), target_role_approved: ok, readiness: ok ? p.readiness : null });
  const crit = target.rows.filter(x => x.relevance === "critical");
  return done(audience({ snapshot_id: `empty_${eid}_${targetRoleId}`, version: 0, created_at: new Date().toISOString(), result_state: "provisional", knowledge_release_id: "placeholder-1", change_reason: null,
    employee: { id: e.id, name: e.name }, current_role: ref(role(e.role_id)), target_role: ref(target), target_role_approved: ok,
    readiness: ok ? { status: "cannot_determine", critical_met: 0, critical_total: crit.length, prerequisites_met: 0, prerequisites_total: 0, main_reason: "No reviewed evidence yet.", already_demonstrated: [], what_would_change_this: "Add a note about real work and review its evidence." } : null,
    requirements: crit.map(x => ({ competency_id: x.competency_id, title: x.title, expected_level: x.expected_level, expected_consistency: x.expected_consistency, status: "insufficient_evidence", actual: null, remaining_difference: "No example of this work yet.", supporting_evidence_ids: [], contrary_evidence_ids: [], rule_ids: [] })),
    evidence: [], patterns: [], employee_interest: null, next_action: null, panel_notes: null }));
}
export async function getSnapshots(eid: string, targetRoleId: string) { person(eid); role(targetRoleId); return done(db.profiles.filter(p => p.employee.id === eid && p.target_role.id === targetRoleId).sort((a, b) => b.version - a.version).map(audience)) }
export async function setInterest(eid: string, targetRoleId: string, interest: T.Interest) {
  if (person(eid).id !== me().employee_id) fail(403, "Only the employee can set this");
  const p = latest(eid, targetRoleId) ?? fail(404, "No result yet"); p.employee_interest = interest; return done(audience(p));
}
export async function submitCorrection(eid: string, competencyId: string, text: string) {
  if (person(eid).id !== me().employee_id) fail(403, "Only the employee can ask for a correction"); if (!text.trim()) fail(400, "Explain what is wrong");
  const c: T.Correction = { id: id("cor"), employee_id: eid, competency_id: competencyId, text, status: "open", created_at: new Date().toISOString() }; db.corrections.push(c); log("request_correction", c.id); return done(c);
}
// Accepting Asha's correction on E07 creates version 2: the main demo moment.
export async function resolveCorrection(correctionId: string, accept: boolean, _effect?: "no_authority" | "wrong_evidence") {
  need("hr"); const c = db.corrections.find(x => x.id === correctionId && x.status === "open") ?? fail(404, "Correction not found"); person(c.employee_id);
  c.status = accept ? "accepted" : "rejected";
  const p = latest("emp_14", "role_rsl");
  if (accept && c.employee_id === "emp_14" && c.competency_id === "E07" && p.version === 1)
    db.profiles.push({ ...copy(seed.profileV2), created_at: new Date().toISOString(), employee_interest: p.employee_interest });
  log(accept ? "accept_correction" : "reject_correction", c.id); return done(c);
}
export async function decide(d: T.DecisionInput) {
  need("hr"); person(d.employee_id); if (!d.reason.trim()) fail(400, "A reason is required");
  const p = db.profiles.find(x => x.snapshot_id === d.snapshot_id && x.employee.id === d.employee_id) ?? fail(404, "Result not found");
  if (latest(d.employee_id, p.target_role.id).version !== d.expected_version || p.version !== d.expected_version) fail(409, "A newer result exists. Reload and try again.");
  p.result_state = ({ approve: "approved", revise: "provisional", reject: "rejected", defer: "deferred" } as const)[d.decision];
  log(`decision_${d.decision}`, `${p.snapshot_id}: ${d.reason}`); return done(audience(p));
}
export async function updateAction(eid: string, targetRoleId: string, a: T.Action) {
  person(eid); const p = latest(eid, targetRoleId); if (!p?.next_action || p.next_action.id !== a.id) return fail(404, "Action not found");
  if (p.next_action.version !== a.version) fail(409, "Someone changed this. Reload and try again.");
  p.next_action = { ...a, version: a.version + 1 }; log("edit_action", a.id); return done(p.next_action);
}
export async function listReleases() { need("admin"); return done(db.releases) }
export async function activateRelease(rid: string) {
  need("admin"); const r = db.releases.find(x => x.id === rid) ?? fail(404, "Release not found"); if (r.rejected) fail(400, "Fix rejected records first");
  db.releases.forEach(x => { if (x.status === "active") x.status = "previous" }); r.status = "active"; log("activate_release", rid); return done(db.releases);
}
export async function rollbackRelease() { need("admin"); const p = db.releases.find(x => x.status === "previous") ?? fail(400, "There is no earlier release"); return activateRelease(p.id) }
export async function listAiUsage() { need("admin"); return done(db.usage) }
export async function listAudit() { need("admin", "hr"); return done(db.audit) }
