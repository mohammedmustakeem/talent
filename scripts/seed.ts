// npm run seed      Loads the demo companies, people, roles, notes and evidence. Running it again resets the demo data.
// It deletes the data of the two demo companies (ten_a, ten_b) only.
import { createClient } from "@supabase/supabase-js";
import { activeKnowledge } from "../lib/ai/knowledge";
import { recalculate } from "../lib/ai/service";
import { riya } from "./benchmark-riya";
import { DEMO_PASSWORD, conversations, employees as baseEmployees, evidence, profileV1, roles as baseRoles, users as baseUsers } from "../lib/mock-data";
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } }), T = ["ten_a", "ten_b"];
const employees = [...baseEmployees, ...riya.employees], roles = [...baseRoles, riya.role].map(r => ({ ...r, rows: r.id === "role_wfp" ? r.rows.map(x => ({ ...x, relevance: x.competency_id === "C06" ? "critical" as const : x.competency_id === "C03" ? "supporting" as const : x.relevance })) : r.rows })), next: Record<string, string> = { role_stm: "role_rsl", role_lead: "role_stm" }, users = [...baseUsers, riya.user];
const ok = <X,>(r: { data: X; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data };

// The exact Master RAG behaviour and pattern signals of the demo evidence
const LINKS: Record<string, { behaviour_id: string; signal_ids: string[] }> = { event_01: { behaviour_id: "O02-L3-B06", signal_ids: [] }, event_02: { behaviour_id: "O02-L3-B06", signal_ids: [] }, event_03: { behaviour_id: "R02-L3-B05", signal_ids: [] }, event_04: { behaviour_id: "R02-L3-B05", signal_ids: [] }, event_05: { behaviour_id: "E07-L3-B04", signal_ids: ["P002-A", "P001-B"] }, event_06: { behaviour_id: "E07-L3-B04", signal_ids: ["P002-B", "P001-B"] } };

async function login(email: string): Promise<string> {
  const made = await admin.auth.admin.createUser({ email, password: DEMO_PASSWORD, email_confirm: true }); if (made.data?.user) return made.data.user.id;
  for (let page = 1; ; page++) { const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 }); if (error) throw error; const u = data.users.find(x => x.email === email); if (u) return u.id; if (data.users.length < 200) throw new Error(`Could not create ${email}: ${made.error?.message}`) }
}
async function main() {
  const know = await activeKnowledge(admin); // titles and behaviours come from the active Master RAG
  for (const t of ["decisions", "snapshots", "panel_notes", "interests", "actions", "corrections", "questions", "evidence_history", "evidence", "jobs", "conversations", "ai_usage", "audit_log", "employee_prerequisites", "role_prerequisites", "company_rules", "app_users", "employees", "role_rows", "roles"]) ok(await admin.from(t).delete().in("tenant_id", T));
  ok(await admin.from("tenants").upsert([{ id: "ten_a", name: "Northfield Services" }, { id: "ten_b", name: "Bluepeak Logistics" }]));
  ok(await admin.from("roles").insert(roles.map(({ rows: _r, ...r }) => ({ ...r, next_role_id: next[r.id] ?? null }))));
  ok(await admin.from("role_rows").insert(roles.flatMap(r => r.rows.map(x => ({ ...x, title: know.competencies.get(x.competency_id)?.title ?? x.title, tenant_id: r.tenant_id, role_id: r.id, role_version: r.version })))));
  ok(await admin.from("employees").insert(employees));
  const ids = new Map<string, string>();
  for (const u of users) { const id = await login(u.email); ids.set(u.id, id); ok(await admin.from("app_users").insert({ id, tenant_id: u.tenant_id, employee_id: u.employee_id, name: u.name, role: u.role })) }
  const notes = new Map(conversations.map(c => [c.id, crypto.randomUUID()])), events = new Map(evidence.map(e => [e.event_id, crypto.randomUUID()]));
  ok(await admin.from("conversations").insert(conversations.map(c => ({ ...c, id: notes.get(c.id), author_user_id: ids.get(c.author_user_id) }))));
  ok(await admin.from("jobs").insert(conversations.map(c => ({ tenant_id: c.tenant_id, conversation_id: notes.get(c.id), status: "done" }))));
  ok(await admin.from("evidence").insert(evidence.map(({ id: _i, source, version: _v, ...e }) => ({ ...e, ...LINKS[e.event_id], tenant_id: "ten_a", employee_id: "emp_14", conversation_id: notes.get(source.conversation_id), event_id: events.get(e.event_id) }))));
  ok(await admin.from("role_prerequisites").insert([{ tenant_id: "ten_a", role_id: "role_rsl", id: "pre_1", title: "Service recovery work sample" }, { tenant_id: "ten_a", role_id: "role_wfp", id: "pre_1", title: "Staffing forecast sample" }]));
  ok(await admin.from("employee_prerequisites").insert({ tenant_id: "ten_a", employee_id: "emp_14", role_id: "role_rsl", prerequisite_id: "pre_1", state: "met" }));
  ok(await admin.from("panel_notes").insert({ tenant_id: "ten_a", employee_id: "emp_14", target_role_id: "role_rsl", text: profileV1.panel_notes }));
  ok(await admin.from("interests").insert({ tenant_id: "ten_a", employee_id: "emp_14", target_role_id: "role_rsl", interest: "interested", shared: true }));
  const [opinion, facts] = [crypto.randomUUID(), crypto.randomUUID()], happened = [crypto.randomUUID(), crypto.randomUUID()], base = { tenant_id: "ten_a", employee_id: "emp_16" };
  ok(await admin.from("conversations").insert([{ ...base, id: opinion, text: riya.opinion, date: "2026-07-20", type: "monthly" }, { ...base, id: facts, text: riya.note, date: "2026-07-21", type: "quarterly" }].map(n => ({ ...n, author_user_id: ids.get("u2"), author_role: "manager", status: "submitted" }))));
  ok(await admin.from("jobs").insert([opinion, facts].map(conversation_id => ({ tenant_id: "ten_a", conversation_id, status: "done" }))));
  ok(await admin.from("evidence").insert(riya.evidence.map(({ event, ...e }) => { const excerpt_start = riya.note.indexOf(e.excerpt); if (excerpt_start < 0) throw new Error("Bad excerpt: " + e.excerpt); return { ...base, ...e, conversation_id: facts, event_id: happened[event - 1], excerpt_start, excerpt_end: excerpt_start + e.excerpt.length, observed_level: "L3", had_authority: true, had_opportunity: true, quality: "moderate", review_state: "accepted" } })));
  ok(await admin.from("role_prerequisites").insert({ tenant_id: "ten_a", role_id: "role_rol", id: "pre_1", title: "Technical work sample" }));
  ok(await admin.from("employee_prerequisites").insert({ ...base, role_id: "role_rol", prerequisite_id: "pre_1", state: "met" }));
  // An example of a company's own rule: one repeated behaviour is not enough for all of Accountability.
  ok(await admin.from("company_rules").insert({ tenant_id: "ten_a", title: "Accountability needs two different behaviours", type: "min_behaviours", role_id: "role_rol", competency_id: "O02", value: "2", reason: "One repeated behaviour shows one part of this skill, not the whole skill.", status: "approved", created_by: ids.get("u3"), approved_by: ids.get("u3"), approved_at: new Date().toISOString() }));
  await recalculate(admin, "ten_a", "emp_14", "role_rsl", null); await recalculate(admin, "ten_a", "emp_16", "role_rol", null);
  console.log("Demo data is ready");
}
main().catch(e => { console.error(e.message); process.exit(1) });
