// Checks everything the AI returns before it is saved. The AI is never trusted about its own sources.
import type { Evidence, Question } from "../types";
import { datedParts, dateOf, findDates } from "./dates";
import { defaultConfig, type RuleConfig } from "./config";

export type CheckedItem = Omit<Evidence, "id" | "version" | "event_id" | "possible_same_event_id" | "source">;
export interface CheckResult { ok: boolean; items: CheckedItem[]; rejected: { reason: string; item: unknown }[]; questions: Pick<Question, "text" | "can_skip">[] }

const QUALITY = ["insufficient", "limited", "moderate", "strong"];
/** The AI says who acted. Code turns that into a level, using the meaning of L1 to L4 in FRS FR-08. */
export const SCOPES = { person_alone: "L1", own_team: "L2", other_leaders: "L3", several_teams: "L3", whole_enterprise: "L4", unclear: null } as const;
/** One behaviour the AI may recognise. Its ID already fixes the competency and the direction. */
export interface Behaviour { id: string; competency_id: string; direction: Evidence["direction"]; text: string }
const text = (x: unknown): x is string => typeof x === "string" && x.trim().length > 0;
const flag = (x: unknown): boolean | null => (typeof x === "boolean" ? x : null);

const plain = (c: string) => (/\s/.test(c) ? " " : "\u2018\u2019\u02bc".includes(c) ? "'" : "\u201c\u201d".includes(c) ? '"' : "\u2010\u2011\u2012\u2013\u2014".includes(c) ? "-" : c);
/** Finds the words in the note. Only spacing, quote marks and dashes may differ; the result always points at the original text. */
export function locate(note: string, part: string): { start: number; end: number } | null {
  const exact = note.indexOf(part); if (exact >= 0) return { start: exact, end: exact + part.length };
  const flat = (s: string) => { let out = ""; const at: number[] = []; for (let i = 0; i < s.length; i++) { const c = plain(s[i]); if (c === " " && out.endsWith(" ")) continue; out += c; at.push(i) } return { out, at } };
  const n = flat(note), p = flat(part.trim()).out, i = p ? n.out.indexOf(p) : -1;
  return i < 0 ? null : { start: n.at[i], end: n.at[i + p.length - 1] + 1 };
}

// Words before "team" that do not name another team, in English and Hinglish: "her team", "Asha ne team ko", "two part-time team members".
const NOT_A_NAME = new Set("my her his our the your their own whole entire full complete a an this that each every same small new one in of for to with and as by when gave let helped made told asked got kept iski uski iska uska meri mera hamari apni apne poori puri pure sari saari ne ko ki ka ke se aur mein me par bhi".split(" "));
const otherTeam = (s: string) => [...s.matchAll(/(?<![\p{L}'’-])([\p{L}-]+) teams?\b(?![ -](?:leads?|leaders?|members?|mates?|meetings?|work)\b)/giu)].some(m => !NOT_A_NAME.has(m[1].toLowerCase()));
const OWN_TEAM = /\b(?:her|his|my|our|the|whole|apni|poori|puri) (?:whole |entire )?team\b(?! leads?| leaders?)|\bteam members?\b|\p{L}['’]s team\b|\bteam ko\b/iu;

/** ok:false means the reply was not usable at all: retry once, then mark the job as failed and keep the note. */
export function checkExtraction(note: { text: string; date: string }, reply: unknown, behaviours: Behaviour[], cfg: RuleConfig = defaultConfig, leaders: string[] = []): CheckResult {
  const out: CheckResult = { ok: false, items: [], rejected: [], questions: [] };
  const r = reply as { evidence?: unknown; questions?: unknown } | null;
  if (!r || typeof r !== "object" || !Array.isArray(r.evidence)) return out;
  out.ok = true;
  const seen = new Set<string>(), dates = findDates(note.text, note.date);
  for (const item of r.evidence) {
    const no = (reason: string) => { out.rejected.push({ reason, item }) };
    if (!item || typeof item !== "object") { no("Not an object"); continue }
    const x = item as Record<string, unknown>;
    if (x.kind === "opinion") { no("Opinion, not an observed event"); continue }
    if (!text(x.excerpt)) { no("No source sentence"); continue }
    const at = locate(note.text, x.excerpt); // positions come from our own search, never from the AI
    if (!at) { no("Source sentence is not in the note"); continue }
    const b = behaviours.find(y => y.id === x.behaviour); if (!b) { no("Unknown behaviour"); continue }
    if (!text(x.action) || !text(x.rationale)) { no("Action or reason is missing"); continue }
    if (!text(x.scope) || !Object.hasOwn(SCOPES, x.scope)) { no("Unknown scope"); continue }
    if (!QUALITY.includes(x.quality as string)) { no("Unknown evidence quality"); continue }
    // "The person did it alone" cannot be right when the AI itself says that a leader acted on it.
    const byLeaders = b.direction === "supporting" && x.scope === "person_alone" && text(x.who_acted) && (/\b(managers?|(team )?leads?|team leaders?|supervisors?)\b/i.test(x.who_acted) || leaders.some(n => (x.who_acted as string).toLowerCase().split(/[^\p{L}\p{M}]+/u).includes(n.toLowerCase())));
    // The AI often says "alone" although the sentence itself names a team lead or another team. Then code corrects the level and a person checks it.
    const said = note.text.slice(at.start, at.end), low = b.direction === "supporting" && !byLeaders && (x.scope === "person_alone" || x.scope === "own_team");
    const raised = !low ? null : leaders.some(n => said.toLowerCase().split(/[^\p{L}\p{M}]+/u).includes(n.toLowerCase())) || /\b(both|the|two|three|her|his|my) (managers|(team )?leads|team leaders|supervisors)\b/i.test(said) ? "other_leaders" as const : otherTeam(said) ? "several_teams" as const : x.scope === "person_alone" && OWN_TEAM.test(said) ? "own_team" as const : null;
    const when = dateOf(dates, at.start, at.end, text(x.date_words) ? locate(note.text, x.date_words) : null);
    if (when && when.date > note.date) { no("Event is dated after the note"); continue }
    const parts = datedParts(note.text, dates, at.start, at.end), many = parts.length > 1 && parts.every(p => p.date <= note.date) ? parts : null;
    const remark = !when ? " (The note does not give a date. Please confirm it.)" : when.sure ? "" : " (Date taken from the rest of the note.)";
    for (const [n, p] of (many ?? [{ date: when?.date ?? note.date, start: at.start, end: at.end }]).entries()) {
    const key = [p.start, p.end, b.id, p.date].join("|"); if (seen.has(key)) { if (!many) no("Duplicate item"); continue }
    seen.add(key); const extra = !!many && (n > 0 || !when), why = `${extra ? " (These words give more than one date. Please check that this is a separate event.)" : ""}${raised ? raised === "own_team" ? " (The team is named here, so the level was raised. Please check it.)" : " (Another leader or team is named here, so the level was raised. Please check it.)" : ""}`;
    out.items.push({
      event_date: p.date, action: x.action, outcome: text(x.outcome) ? x.outcome : null, excerpt: note.text.slice(p.start, p.end), excerpt_start: p.start, excerpt_end: p.end,
      competency_id: b.competency_id, observed_level: SCOPES[byLeaders ? "other_leaders" : raised ?? (x.scope as keyof typeof SCOPES)], direction: b.direction, had_authority: flag(x.had_authority), had_opportunity: flag(x.had_opportunity),
      quality: x.quality as Evidence["quality"], behaviour_id: null, signal_ids: [], rationale: x.rationale.replace(/\b[A-Z]\d\d\.(?:shows|against)\b/g, "the expected behaviour") + (many ? "" : remark) + why, review_state: (when || many) && !extra && !raised ? "proposed" : "clarification",
    });
    }
  }
  // If the AI also returned the second event by itself, keep that one.
  out.items = out.items.filter(i => !(i.rationale.includes("more than one date") && out.items.some(o => o !== i && !o.rationale.includes("more than one date") && o.event_date === i.event_date && o.competency_id === i.competency_id && o.direction === i.direction)));
  // The same words read both as a strength and as a gap: a person must decide.
  for (const i of out.items) if (out.items.some(o => o.direction !== i.direction && o.excerpt_start < i.excerpt_end && o.excerpt_end > i.excerpt_start)) { i.review_state = "clarification"; i.rationale += " (The AI read these words both as a strength and as a gap. Please check.)" }
  const dated = out.items.every(i => !i.rationale.includes("does not give a date"));
  if (Array.isArray(r.questions) && out.items.length) out.questions = r.questions.filter(text).filter(q => !/\byear\b|\b20\d\d\b/i.test(q) && !(dated && /\b(what|which|exact) dates?\b|^when\b/i.test(q))).slice(0, cfg.max_questions).map(q => ({ text: q, can_skip: true }));
  return out;
}

const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
/** Approved questions come first (FR-15). Asked only for a gap where it is unknown whether the person was allowed to decide. */
export function chooseQuestions(r: CheckResult, nudges: Map<string, string>, cfg: RuleConfig = defaultConfig): CheckResult["questions"] {
  const open = r.items.filter(i => i.direction === "contrary" && i.had_authority === null).flatMap(i => nudges.get(i.competency_id) ?? []);
  return [...new Set([...open, ...r.questions.map(q => q.text)])].slice(0, cfg.max_questions).map(text => ({ text, can_skip: true }));
}

/** Suggests an existing event that may be the same one. A person must confirm it. Pass evidence for the same employee only. */
export function suggestSameEvent(item: Pick<Evidence, "event_date" | "action" | "excerpt">, existing: Evidence[], cfg: RuleConfig = defaultConfig): string | null {
  const a = words(`${item.action} ${item.excerpt}`); let best: { id: string; score: number } | null = null;
  for (const e of existing) {
    if (e.review_state === "rejected" || Math.abs(Date.parse(e.event_date) - Date.parse(item.event_date)) / 864e5 > cfg.same_event_days) continue;
    const b = words(`${e.action} ${e.excerpt}`), score = [...a].filter(w => b.has(w)).length / Math.max(1, Math.min(a.size, b.size));
    if (score >= cfg.same_event_overlap && (!best || score > best.score)) best = { id: e.event_id, score };
  }
  return best?.id ?? null;
}
