// Everything the API routes need from the AI side. No web framework code here.
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError } from "../types";
import type { Action, Evidence, EvidenceResponse, Job, KnowledgeRelease, ManualEvidence, Profile, ReviewInput, Role, UserRole } from "../types";
import { chooseQuestions, locate, suggestSameEvent } from "./checks";
import { extractEvidence, NoteTooLong } from "./extract";
import { activeKnowledge, type Knowledge } from "./knowledge";
import { callModel, type CallModel } from "./llm";
import { buildProfile } from "./profile";

export interface AppUser { id: string; tenant_id: string; employee_id: string | null; name: string; role: UserRole }
/** db = this person's own access (use it for permission checks). admin = full access (use it only after a check). */
export interface AiContext { db: SupabaseClient; admin: SupabaseClient; user: AppUser }
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Res = { data: unknown; error: { message: string; code?: string } | null };

const ok = <T = Row,>(r: Res): T => { if (r.error) throw new Error(r.error.message); return r.data as T };
const fail = (s: number, m: string): never => { throw new ApiError(s, m) };
const uuid = (x: string, what: string) => (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x) ? x : fail(404, `${what} not found`));
const need = (c: AiContext, ...r: UserRole[]) => { if (!r.includes(c.user.role)) fail(403, "You do not have access to this") };
const log = async (c: AiContext, action: string, target: string) => { ok(await c.admin.from("audit_log").insert({ tenant_id: c.user.tenant_id, user_id: c.user.id, action, target })) };
const note = async (c: AiContext, id: string) => ok<Row | null>(await c.db.from("conversations").select("*").eq("id", uuid(id, "Note")).maybeSingle()) ?? fail(404, "Note not found");
const person = async (c: AiContext, id: string) => ok<Row | null>(await c.db.from("employees").select("*").eq("tenant_id", c.user.tenant_id).eq("id", id).maybeSingle()) ?? fail(404, "Employee not found");
const toJob = (j: Row): Job => ({ id: j.id, conversation_id: j.conversation_id, status: j.status, error: j.error });
const EVIDENCE = "*, conversations!inner(author_role)";
const toEvidence = ({ conversations, tenant_id: _t, employee_id: _e, conversation_id, ...e }: Row) => ({ ...e, source: { author_role: conversations.author_role, conversation_id } }) as Evidence;

/** Reads every page: the database returns at most 1000 rows at once, and missed evidence would make a wrong answer look right. */
async function allEvidence(admin: SupabaseClient, t: string, employeeId: string): Promise<Evidence[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 500) { const part = ok<Row[]>(await admin.from("evidence").select(EVIDENCE).eq("tenant_id", t).eq("employee_id", employeeId).order("event_date").order("id").range(from, from + 499)); out.push(...part); if (part.length < 500) return out.map(toEvidence) }
}

/** Submitted notes of this person that nobody has read yet: the AI is still working, or it failed. */
async function unreadNotes(admin: SupabaseClient, t: string, employeeId: string): Promise<{ id: string; failed: boolean }[]> {
  const list = ok<Row[]>(await admin.from("conversations").select("id, jobs(status)").eq("tenant_id", t).eq("employee_id", employeeId).eq("status", "submitted").order("id"));
  return list.filter(n => !n.jobs.some((j: Row) => j.status === "done")).map(n => ({ id: n.id, failed: !n.jobs.some((j: Row) => ["queued", "running"].includes(j.status)) }));
}

// ---------- Notes ----------
export async function startAnalysis(c: AiContext, conversationId: string): Promise<{ job: Job; isNew: boolean }> {
  const n = await note(c, conversationId); if (n.author_user_id !== c.user.id) fail(404, "Note not found"); if (!n.text.trim()) fail(400, "Write a note first");
  const live = async () => ok<Row | null>(await c.admin.from("jobs").select("*").eq("conversation_id", n.id).neq("status", "failed").maybeSingle());
  const old = await live(); if (old) return { job: toJob(old), isNew: false };
  const made = await c.admin.from("jobs").insert({ tenant_id: n.tenant_id, conversation_id: n.id }).select().single();
  if (made.error?.code === "23505") return { job: toJob((await live())!), isNew: false }; // double click: the database allows one live job
  const job = ok(made);
  ok(await c.admin.from("conversations").update({ status: "submitted" }).eq("id", n.id));
  // The author rewrote a note that the AI could not read: the failed one becomes a private draft again, so it is not waited for.
  const same = ok<Row[]>(await c.admin.from("conversations").select("id").eq("tenant_id", n.tenant_id).eq("employee_id", n.employee_id).eq("author_user_id", c.user.id).eq("date", n.date).eq("status", "submitted").neq("id", n.id)).map(x => x.id as string);
  const replaced = same.length ? (await unreadNotes(c.admin, n.tenant_id, n.employee_id)).filter(x => x.failed && same.includes(x.id)).map(x => x.id) : [];
  if (replaced.length) ok(await c.admin.from("conversations").update({ status: "draft" }).in("id", replaced));
  await log(c, "submit_note", n.id);
  return { job: toJob(job), isNew: true };
}
const FAILED = "The AI could not read this note. Your note is saved.";
/** Runs in the background after the reply was sent. Never throws. */
export async function runJob(admin: SupabaseClient, jobId: string, call: CallModel = callModel): Promise<void> {
  const job = ok<Row | null>(await admin.from("jobs").update({ status: "running" }).eq("id", jobId).eq("status", "queued").select().maybeSingle()); if (!job) return;
  try {
    const n = ok(await admin.from("conversations").select("*").eq("id", job.conversation_id).single()), t = n.tenant_id;
    const [emp, roles, know] = [ok(await admin.from("employees").select("name, role_id").eq("tenant_id", t).eq("id", n.employee_id).single()), ok<Row[]>(await admin.from("roles").select("id, title, version, status").eq("tenant_id", t)), await activeKnowledge(admin)];
    const rows = ok<Row[]>(await admin.from("role_rows").select("role_id, role_version, competency_id").eq("tenant_id", t).eq("relevance", "critical"));
    const wanted = [...new Set(rows.filter(r => roles.some(x => x.status === "approved" && x.id === r.role_id && x.version === r.role_version)).map(r => r.competency_id as string))].sort();
    const guides = wanted.flatMap(id => { const k = know.competencies.get(id); if (!k) console.warn(`Competency ${id} is critical but not in the knowledge release`); return k ? [{ id, title: k.title, shows: k.shows, against: k.against }] : [] });
    const title = (id: string) => roles.find(x => x.id === id)?.title ?? "", spoken = new Set<string>(n.text.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []);
    const team = ok<Row[]>(await admin.from("employees").select("name, role_id").eq("tenant_id", t).eq("manager_id", n.employee_id)); // direct reports, and of those only the ones named in the note
    const people = team.filter(p => spoken.has(p.name.toLowerCase().split(" ")[0])).map(p => ({ name: p.name, role: title(p.role_id), reports_to_person: true }));
    const { result, calls } = await extractEvidence({ text: n.text, date: n.date, author_role: n.author_role }, { name: emp.name, role: title(emp.role_id) }, people, guides, call, know.config);
    if (calls.length) ok(await admin.from("ai_usage").insert(calls.map(x => ({ tenant_id: t, task: "evidence_extraction", model: x.model ?? process.env.AI_MODEL ?? "none", input_tokens: x.input_tokens ?? 0, output_tokens: x.output_tokens ?? 0, cost_usd: x.cost_usd ?? 0, latency_ms: x.latency_ms, ok: x.ok }))));
    if (!result) throw new Error(calls.at(-1)?.error ?? "The AI reply was not usable");
    if (result.rejected.length) console.warn(`Job ${jobId}: rejected ${result.rejected.map(r => r.reason).join("; ")}`);
    const existing = await allEvidence(admin, t, n.employee_id), ids = new Map<string, string>();
    const items = result.items.map(x => { // one incident in one note is one event, even if it shows several competencies
      const k = `${x.event_date}|${x.excerpt}|${x.action}`; if (!ids.has(k)) ids.set(k, crypto.randomUUID());
      return { ...x, tenant_id: t, employee_id: n.employee_id, conversation_id: n.id, event_id: ids.get(k), possible_same_event_id: suggestSameEvent(x, existing, know.config) };
    });
    if (items.length) ok(await admin.from("evidence").insert(items));
    const questions = chooseQuestions(result, know.nudges, know.config);
    if (questions.length) ok(await admin.from("questions").insert(questions.map(q => ({ tenant_id: t, conversation_id: n.id, text: q.text }))));
    ok(await admin.from("jobs").update({ status: "done" }).eq("id", jobId));
  } catch (e) { console.error(`Job ${jobId}:`, e); await admin.from("jobs").update({ status: "failed", error: e instanceof NoteTooLong ? e.message : FAILED }).eq("id", jobId) }
}
export async function getJob(c: AiContext, jobId: string): Promise<Job> {
  const j = ok<Row | null>(await c.db.from("jobs").select("*").eq("id", uuid(jobId, "Job")).maybeSingle()) ?? fail(404, "Job not found");
  if (["queued", "running"].includes(j.status) && Date.now() - Date.parse(j.created_at) > 5 * 60_000) { // the server stopped half way: allow a retry
    const gone = ok<Row | null>(await c.admin.from("jobs").update({ status: "failed", error: FAILED }).eq("id", j.id).eq("status", j.status).select().maybeSingle()); if (gone) return toJob(gone);
  }
  return toJob(j);
}
export async function getEvidence(c: AiContext, conversationId: string): Promise<EvidenceResponse> {
  const n = await note(c, conversationId);
  const list = ok<Row[]>(await c.db.from("evidence").select(EVIDENCE).eq("conversation_id", n.id).order("event_date").order("id")), q = ok<Row[]>(await c.db.from("questions").select("id, text").eq("conversation_id", n.id).is("answer", null).eq("skipped", false)), a = ok<Row[]>(await c.db.from("questions").select("text, answer").eq("conversation_id", n.id).not("answer", "is", null));
  const unread = n.status === "submitted" && (await unreadNotes(c.admin, n.tenant_id, n.employee_id)).some(x => x.id === n.id && x.failed);
  return { conversation_id: n.id, evidence: list.map(toEvidence), questions: q.map(x => ({ id: x.id, text: x.text, can_skip: true })), answers: a.map(x => ({ question: x.text, answer: x.answer })), unread };
}
export async function answerQuestion(c: AiContext, conversationId: string, questionId: string, answer: string | null) {
  const n = await note(c, conversationId), a = typeof answer === "string" && answer.trim() ? answer.trim() : null;
  const q = ok<Row | null>(await c.admin.from("questions").update({ answer: a, skipped: a === null }).eq("id", uuid(questionId, "Question")).eq("conversation_id", n.id).select("id").maybeSingle());
  if (!q) fail(404, "Question not found"); return null;
}
/** The way out when the AI cannot read a note: a manager or HR records the evidence. An empty list means "read, nothing to record". */
export async function addManualEvidence(c: AiContext, conversationId: string, items: ManualEvidence[]): Promise<EvidenceResponse> {
  need(c, "manager", "hr"); const n = await note(c, conversationId), t = n.tenant_id;
  if (n.employee_id === c.user.employee_id) fail(403, "You cannot record evidence about yourself");
  if (!Array.isArray(items) || items.length > 20) fail(400, "Send a list of at most 20 items");
  if (!(await unreadNotes(c.admin, t, n.employee_id)).some(x => x.id === n.id && x.failed)) fail(409, "This note was already read. Reload and try again.");
  const know = await activeKnowledge(c.admin), existing = await allEvidence(c.admin, t, n.employee_id), choice = (x: unknown) => (x === true || x === false ? x : null);
  const rows = items.map((x, i) => {
    const no = (m: string) => fail(400, `Item ${i + 1}: ${m}`), at = (typeof x?.excerpt === "string" && x.excerpt.trim() && locate(n.text, x.excerpt)) || no("copy the sentence exactly from the note");
    if (!know.competencies.has(x.competency_id)) no("unknown competency"); if (typeof x.action !== "string" || !x.action.trim()) no("describe what the person did");
    if (!["supporting", "contrary"].includes(x.direction)) no("choose supports or goes against"); if (x.observed_level !== null && !["L1", "L2", "L3", "L4"].includes(x.observed_level)) no("unknown level"); if (!["insufficient", "limited", "moderate", "strong"].includes(x.quality)) no("unknown quality");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(x.event_date ?? "") || Number.isNaN(Date.parse(x.event_date)) || x.event_date > n.date) no("the date must not be after the note");
    const excerpt = n.text.slice(at.start, at.end), action = x.action.trim();
    return { tenant_id: t, employee_id: n.employee_id, conversation_id: n.id, event_date: x.event_date, action, outcome: typeof x.outcome === "string" && x.outcome.trim() ? x.outcome.trim() : null, excerpt, excerpt_start: at.start, excerpt_end: at.end, competency_id: x.competency_id, observed_level: x.observed_level, direction: x.direction,
      had_authority: choice(x.had_authority), had_opportunity: choice(x.had_opportunity), quality: x.quality, rationale: `Recorded by ${c.user.name}, not by the AI.`, review_state: "accepted", possible_same_event_id: suggestSameEvent({ event_date: x.event_date, action, excerpt }, existing, know.config) };
  });
  const job = await c.admin.from("jobs").insert({ tenant_id: t, conversation_id: n.id, status: "done" }).select("id").single();
  if (job.error?.code === "23505") fail(409, "This note is being read now. Reload and try again."); const jobId = ok(job).id;
  if (rows.length) { const saved = await c.admin.from("evidence").insert(rows); if (saved.error) { await c.admin.from("jobs").update({ status: "failed", error: FAILED }).eq("id", jobId); ok(saved) } }
  await log(c, "manual_evidence", n.id); await recalculateAll(c.admin, t, n.employee_id, `Evidence recorded by ${c.user.name}`);
  return getEvidence(c, conversationId);
}
export async function reviewEvidence(c: AiContext, evidenceId: string, input: ReviewInput): Promise<Evidence> {
  need(c, "manager", "hr");
  const e = ok<Row | null>(await c.db.from("evidence").select(EVIDENCE).eq("id", uuid(evidenceId, "Evidence")).maybeSingle()) ?? fail(404, "Evidence not found");
  if (e.employee_id === c.user.employee_id) fail(403, "You cannot review evidence about yourself");
  if (e.version !== input.expected_version) fail(409, "Someone changed this. Reload and try again.");
  const state = ({ accept: "accepted", edit: "accepted", reject: "rejected", conflict: "conflict", clarify: "clarification" } as Record<string, string>)[input.decision] ?? fail(400, "Unknown decision"), set: Row = { review_state: state };
  if (input.decision === "edit") {
    const x = input.changes ?? {};
    if (x.action !== undefined) set.action = x.action?.trim() || fail(400, "Action cannot be empty");
    if (x.outcome !== undefined) set.outcome = x.outcome;
    if (x.direction !== undefined) set.direction = ["supporting", "contrary"].includes(x.direction) ? x.direction : fail(400, "Unknown direction");
    if (x.observed_level !== undefined) set.observed_level = x.observed_level === null || ["L1", "L2", "L3", "L4"].includes(x.observed_level) ? x.observed_level : fail(400, "Unknown level");
    for (const f of ["had_authority", "had_opportunity"] as const) if (x[f] !== undefined) set[f] = x[f] === null || typeof x[f] === "boolean" ? x[f] : fail(400, "Choose yes, no or unknown");
    if (x.competency_id !== undefined) { if (!ok<Row[]>(await c.db.from("role_rows").select("competency_id").eq("competency_id", x.competency_id).limit(1)).length) fail(400, "Unknown competency"); set.competency_id = x.competency_id }
  }
  if (input.same_event !== undefined && e.possible_same_event_id) { if (input.same_event) set.event_id = e.possible_same_event_id; set.possible_same_event_id = null }
  const saved = ok<Row | null>(await c.db.from("evidence").update(set).eq("id", e.id).eq("version", input.expected_version).select(EVIDENCE).maybeSingle()) ?? fail(409, "Someone changed this. Reload and try again.");
  await log(c, `evidence_${input.decision}`, e.id); await recalculateAll(c.admin, e.tenant_id, e.employee_id, `Evidence reviewed: ${input.decision}`);
  return toEvidence(saved);
}

// ---------- Readiness ----------
async function loadRole(admin: SupabaseClient, t: string, id: string): Promise<Role> {
  const r = ok<Row | null>(await admin.from("roles").select("*").eq("tenant_id", t).eq("id", id).maybeSingle()) ?? fail(404, "Role not found");
  return { ...r, rows: ok<Row[]>(await admin.from("role_rows").select("competency_id, title, relevance, expected_level, expected_consistency").eq("tenant_id", t).eq("role_id", id).eq("role_version", r.version).order("competency_id")) } as unknown as Role;
}
const latestRow = async (admin: SupabaseClient, t: string, e: string, r: string) => ok<Row | null>(await admin.from("snapshots").select("*").eq("tenant_id", t).eq("employee_id", e).eq("target_role_id", r).order("version", { ascending: false }).limit(1).maybeSingle());
const toAction = (a: Row): Action => ({ id: a.id, version: a.version, text: a.text, owner: a.owner, sponsor: a.sponsor, review_date: a.review_date, proof: a.proof });

async function compute(admin: SupabaseClient, t: string, emp: Row, roleId: string, previous: Profile | null, reason: string | null): Promise<Profile> {
  const [target, current, know] = [await loadRole(admin, t, roleId), await loadRole(admin, t, emp.role_id), await activeKnowledge(admin)];
  const evidence = await allEvidence(admin, t, emp.id);
  const pre = ok<Row[]>(await admin.from("role_prerequisites").select("id, title").eq("tenant_id", t).eq("role_id", roleId)), have = ok<Row[]>(await admin.from("employee_prerequisites").select("prerequisite_id, state").eq("tenant_id", t).eq("employee_id", emp.id).eq("role_id", roleId));
  return buildProfile({ snapshot_id: "", now: new Date().toISOString(), employee: { id: emp.id, name: emp.name }, current_role: current, target_role: target, evidence, patterns: know.patterns, config: know.config, anchors: know.anchors, previous, change_reason: reason,
    prerequisites: pre.map(p => ({ id: p.id, title: p.title, state: have.find(h => h.prerequisite_id === p.id)?.state ?? "unknown" })), coverage_complete: true, // unread notes are handled in getProfile, so they never create a version
    interest: null, next_action: null, panel_notes: null });
}
// The database returns JSON keys in another order, so sort them before comparing.
const sorted = (x: unknown): unknown => (Array.isArray(x) ? x.map(sorted) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : x);
const signature = (p: Profile) => JSON.stringify(sorted([p.knowledge_release_id, p.target_role, p.readiness, p.requirements, p.patterns]));
const blocker = (p: Profile) => { const s = ["shortfall", "disputed", "no_opportunity", "insufficient_evidence"].map(x => p.requirements.find(r => r.status === x)).find(Boolean); return s ? `${s.competency_id}:${s.status}` : p.readiness?.status ?? "none" };

/** Adds a new version if the answer changed. Old versions are never touched. */
export async function recalculate(admin: SupabaseClient, t: string, employeeId: string, roleId: string, reason: string | null, decidedBy?: string): Promise<Row | null> {
  const emp = ok(await admin.from("employees").select("*").eq("tenant_id", t).eq("id", employeeId).single());
  for (let attempt = 0; attempt < 3; attempt++) {
    const old = await latestRow(admin, t, employeeId, roleId), before = (old?.result ?? null) as Profile | null, p = await compute(admin, t, emp, roleId, before, old ? reason : null);
    if (before && signature(before) === signature(p)) return old;
    const next_action = await planAction(admin, t, emp, roleId, before, p, await activeKnowledge(admin), decidedBy);
    const saved = await admin.from("snapshots").insert({ tenant_id: t, employee_id: employeeId, target_role_id: roleId, version: p.version, knowledge_release_id: p.knowledge_release_id, change_reason: p.change_reason, result: { ...p, next_action } }).select().single();
    if (saved.error?.code === "23505") continue; // someone else saved this version first: compute again
    return ok(saved);
  }
  throw new Error("Could not save the new result");
}
async function recalculateAll(admin: SupabaseClient, t: string, employeeId: string, reason: string, decidedBy?: string) {
  const roles = ok<Row[]>(await admin.from("snapshots").select("target_role_id").eq("tenant_id", t).eq("employee_id", employeeId));
  for (const id of new Set(roles.map(r => r.target_role_id as string))) await recalculate(admin, t, employeeId, id, reason, decidedBy);
}
/** Keeps the current action, including people's edits, until the main open point changes. */
async function planAction(admin: SupabaseClient, t: string, emp: Row, roleId: string, before: Profile | null, now: Profile, know: Knowledge, decidedBy?: string): Promise<Action | null> {
  const old = ok<Row | null>(await admin.from("actions").select("*").eq("tenant_id", t).eq("employee_id", emp.id).eq("target_role_id", roleId).maybeSingle());
  if (old && before && blocker(before) === blocker(now)) return toAction(old);
  const r = ["shortfall", "disputed", "no_opportunity", "insufficient_evidence"].map(s => now.requirements.find(x => x.status === s)).find(Boolean); if (!r) return old ? toAction(old) : null;
  const boss = emp.manager_id ? ok<Row | null>(await admin.from("employees").select("name").eq("tenant_id", t).eq("id", emp.manager_id).maybeSingle())?.name : null, manager = boss ?? "HR";
  const dev = know.development.get(`${r.competency_id}-${r.expected_level}`); // the approved library comes first (FR-26)
  const plan = { shortfall: [dev?.stretch ?? `Practise this in the next live assignment: ${r.title}.`, emp.name, manager], no_opportunity: decidedBy ? [`Agree with ${decidedBy} how this decision is covered in time, or who may take it: ${r.title}.`, decidedBy, manager] : [`Confirm who can give the authority for this work: ${r.title}.`, manager, "HR"], disputed: [`Resolve the conflicting accounts about: ${r.title}.`, manager, "HR"], insufficient_evidence: [dev?.stretch ?? `Agree one real assignment that can show this: ${r.title}.`, emp.name, manager], met: ["", "", ""] }[r.status];
  const row = { tenant_id: t, employee_id: emp.id, target_role_id: roleId, text: plan[0], owner: plan[1], sponsor: plan[2], review_date: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), proof: ["shortfall", "insufficient_evidence"].includes(r.status) && dev ? dev.proof : "Existing work records from two separate occasions" };
  return toAction(ok(old ? await admin.from("actions").update({ ...row, version: old.version + 1 }).eq("id", old.id).select().single() : await admin.from("actions").insert(row).select().single()));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function present(c: AiContext, rows: Row[], employeeId: string, roleId: string): Promise<Profile[]> {
  const t = c.user.tenant_id, of = (q: any) => q.eq("tenant_id", t).eq("employee_id", employeeId).eq("target_role_id", roleId);
  const decisions = rows.length ? ok<Row[]>(await c.admin.from("decisions").select("snapshot_id, decision").in("snapshot_id", rows.map(r => r.id)).order("created_at")) : [];
  const interest = ok<Row | null>(await of(c.admin.from("interests").select("interest")).maybeSingle())?.interest ?? null, action = ok<Row | null>(await of(c.admin.from("actions").select("*")).maybeSingle());
  const notes = c.user.role === "hr" ? ok<Row[]>(await of(c.db.from("panel_notes").select("text")).order("created_at")).map(n => n.text).join("\n") || null : undefined; // other roles never receive this field
  return rows.map((r, i) => {
    const { panel_notes: _p, ...p } = r.result as Profile, d = decisions.filter(x => x.snapshot_id === r.id).at(-1)?.decision as string | undefined;
    return { ...p, snapshot_id: r.id, version: r.version, created_at: r.created_at, result_state: (({ approve: "approved", revise: "provisional", reject: "rejected", defer: "deferred" } as const)[d as "approve"]) ?? "provisional",
      employee_interest: interest, next_action: i === 0 && action ? toAction(action) : p.next_action, ...(notes === undefined ? {} : { panel_notes: notes }) };
  });
}
export async function getProfile(c: AiContext, employeeId: string, roleId: string): Promise<Profile> {
  const emp = await person(c, employeeId), t = c.user.tenant_id, target = await loadRole(c.admin, t, roleId), approved = target.status === "approved"; let row = await latestRow(c.admin, t, employeeId, roleId);
  if (approved && (!row || row.result.target_role.version !== target.version)) {
    const any = ok<Row[]>(await c.admin.from("evidence").select("id").eq("tenant_id", t).eq("employee_id", employeeId).eq("review_state", "accepted").limit(1));
    if (row || any.length) row = await recalculate(c.admin, t, employeeId, roleId, "Role requirements changed");
  }
  if (!row) { const p = await compute(c.admin, t, emp, roleId, null, null); row = { id: `empty_${employeeId}_${roleId}`, version: 0, created_at: p.created_at, result: p }; const { panel_notes: _p, ...rest } = p; return { ...rest, snapshot_id: row.id, version: 0, ...(c.user.role === "hr" ? { panel_notes: null } : {}) } }
  const [p] = await present(c, [row], employeeId, roleId), unread = await unreadNotes(c.admin, t, employeeId);
  // A confident answer must not hide a note that nobody has read (AR-14). The saved version stays as it is.
  if (approved && unread.length && p.readiness) p.readiness = { ...p.readiness, status: "cannot_determine", main_reason: unread.some(x => x.failed) ? "Incomplete coverage: a submitted note could not be read. Retry it, or record its evidence by hand." : "Incomplete coverage: a new note is still being read.", what_would_change_this: "Finish reading every submitted note." };
  return approved ? p : { ...p, target_role: { id: target.id, version: target.version, title: target.title, level: target.level }, target_role_approved: false, readiness: null };
}
export async function getSnapshots(c: AiContext, employeeId: string, roleId: string): Promise<Profile[]> {
  await person(c, employeeId);
  return present(c, ok<Row[]>(await c.db.from("snapshots").select("*").eq("tenant_id", c.user.tenant_id).eq("employee_id", employeeId).eq("target_role_id", roleId).order("version", { ascending: false })), employeeId, roleId);
}
/** effect says what an accepted correction means. "no_authority": the person was not allowed to decide; decidedBy names who was, for example "Finance", and gets the next action. "wrong_evidence": it did not happen like that. */
export async function resolveCorrection(c: AiContext, correctionId: string, accept: boolean, effect: "no_authority" | "wrong_evidence" = "no_authority", decidedBy?: string) {
  need(c, "hr"); if (typeof accept !== "boolean" || !["no_authority", "wrong_evidence"].includes(effect)) fail(400, "Choose accept or reject");
  const x = ok<Row | null>(await c.db.from("corrections").update({ status: accept ? "accepted" : "rejected" }).eq("id", uuid(correctionId, "Correction")).eq("status", "open").select().maybeSingle()) ?? fail(404, "Correction not found");
  if (accept) {
    ok(await c.admin.from("evidence").update(effect === "no_authority" ? { had_authority: false } : { review_state: "rejected" }).eq("tenant_id", x.tenant_id).eq("employee_id", x.employee_id).eq("competency_id", x.competency_id).eq("direction", "contrary").eq("review_state", "accepted"));
    await recalculateAll(c.admin, x.tenant_id, x.employee_id, `Correction accepted: ${x.text}`, effect === "no_authority" && typeof decidedBy === "string" && decidedBy.trim() ? decidedBy.trim().slice(0, 80) : undefined);
  }
  await log(c, accept ? "accept_correction" : "reject_correction", x.id);
  return { id: x.id, employee_id: x.employee_id, competency_id: x.competency_id, text: x.text, status: x.status, created_at: x.created_at };
}

// ---------- Knowledge ----------
export async function listReleases(c: AiContext): Promise<KnowledgeRelease[]> { need(c, "admin"); return ok(await c.admin.from("knowledge_releases").select("id, status, imported, rejected, errors, loaded_at").order("loaded_at", { ascending: false })) }
export async function activateRelease(c: AiContext, id: string) {
  need(c, "admin"); const r = ok<Row | null>(await c.admin.from("knowledge_releases").select("rejected").eq("id", id).maybeSingle()) ?? fail(404, "Release not found"); if (r.rejected) fail(400, "Fix rejected records first");
  ok(await c.admin.rpc("activate_release", { rid: id })); await log(c, "activate_release", id); return listReleases(c);
}
export async function rollbackRelease(c: AiContext) {
  need(c, "admin"); const p = ok<Row | null>(await c.admin.from("knowledge_releases").select("id").eq("status", "previous").order("activated_at", { ascending: false }).limit(1).maybeSingle()) ?? fail(400, "There is no earlier release"); return activateRelease(c, p.id);
}
