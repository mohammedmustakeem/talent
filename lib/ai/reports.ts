// Three written views of ONE saved assessment. No AI call: every sentence is filled from reviewed evidence and the Master RAG.
import type { Audience, Evidence, Profile, Report, Requirement } from "../types";
import type { Knowledge } from "./knowledge";
import { evidenceQuality } from "./rules";

const day = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const and = (x: string[]) => (x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} and ${x.at(-1)}`);
const dot = (s: string) => (/[.?!]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
const STATUS: Record<Requirement["status"], string> = { met: "shown", shortfall: "a verified gap", insufficient_evidence: "still open", no_opportunity: "no fair opportunity yet", disputed: "disputed" };
type Line = Report["sections"][number]["lines"][number];

export function buildReport(p: Profile, know: Knowledge, audience: Audience, hasTarget: boolean, manager: string): Report {
  const first = p.employee.name.split(" ")[0], ev = new Map(p.evidence.map(e => [e.id, e])), pick = (ids: string[]) => ids.flatMap(id => ev.get(id) ?? []);
  const reqs = p.requirements.map(r => { const mine = p.evidence.filter(e => e.competency_id === r.competency_id && e.review_state === "accepted"); return { ...r, d: know.diagnosis.get(`${r.competency_id}-${r.expected_level}`), good: pick(r.supporting_evidence_ids), bad: pick(r.contrary_evidence_ids), blocked: mine.filter(e => e.had_authority === false || e.had_opportunity === false), mine } });
  const events = (list: Evidence[]) => [...new Map(list.map(e => [e.event_id, e])).values()].sort((a, b) => a.event_date.localeCompare(b.event_date));
  const facts = (list: Evidence[]): Line[] => events(list).map(e => ({ text: `${day(e.event_date)}: ${dot(e.action)}${e.outcome ? ` ${dot(e.outcome)}` : ""}`, evidence_ids: list.filter(x => x.event_id === e.event_id).map(x => x.id) }));
  const by = (s: Requirement["status"]) => reqs.filter(r => r.status === s), gap = by("shortfall"), none = by("no_opportunity"), dispute = by("disputed"), open = by("insufficient_evidence"), good = reqs.filter(r => r.good.length), a = p.next_action, t = (text: string, evidence_ids?: string[]): Line => (evidence_ids ? { text, evidence_ids } : { text });
  const incomplete = p.readiness?.main_reason.startsWith("Incomplete coverage") ? [t(p.readiness.main_reason)] : [];
  const sections: Report["sections"] = [], add = (heading: string, lines: Line[]) => { if (lines.length) sections.push({ heading, lines }) };
  const answer = p.readiness ? { ready_now: "every critical requirement is shown, subject to approval by a person", not_yet_demonstrated: "not yet demonstrated at the required standard", cannot_determine: "cannot be determined yet" }[p.readiness.status] : "";
  const compare = hasTarget && p.readiness ? [t(`${p.target_role.title}: ${answer}. ${p.readiness.critical_met} of ${p.readiness.critical_total} critical requirements shown.`), ...reqs.map(r => t(`${r.title}: ${STATUS[r.status]}.`, r.mine.map(e => e.id)))] : [];

  if (audience === "employee") {
    add("Please note", incomplete);
    add("What you did well", good.length ? [...good.flatMap(r => facts(r.good)), t("Keep doing this. It is recorded with the dates above.")] : [t("There is no reviewed example yet. This is not a judgement about your work.")]);
    add("What to change", gap.flatMap(r => [...facts(r.bad), t(`What the role asks here: ${dot(know.anchors.get(`${r.competency_id}-${r.expected_level}`) ?? r.title)}`)]));
    add("Not counted against you", none.flatMap(r => [...facts(r.blocked), t(`You did not have the authority or a fair chance here, so this is not a gap (${r.title}).`)]));
    if (a) add("What to try next", [t(dot(a.text)), ...gap.slice(0, 1).flatMap(r => (r.d ? [t(`A small step first: ${dot(r.d.practice)}`), t(`Support you can ask ${manager} for: ${dot(r.d.sponsor)}`), t(`You will know it worked when: ${dot(r.d.success)}`)] : [])), t(`Look at it together on ${day(a.review_date)}.`)]);
    add("Still open", [...open.map(r => t(`${r.title}: ${r.remaining_difference}`)), ...dispute.map(r => t(`${r.title}: the accounts do not agree. A reviewer will settle this first.`))]);
    if (compare.length) add("Compared with the role you chose", [...compare, t("This is not a decision about a job or a promotion.")]);
    add("If something is wrong", [t("Use “Request correction” on the requirement and say what is wrong. A person reviews it, and the earlier version is kept.")]);
  } else if (audience === "manager") {
    add("Please note", incomplete);
    add("Start by recognising", good.length ? good.flatMap(r => facts(r.good)) : [t(`There is no reviewed good example yet. Ask ${first} for one recent piece of work.`)]);
    for (const r of gap) {
      add(`What to find out: ${r.title}`, [...facts(r.bad), ...(r.d ? [t(`Open with: “${r.d.probe}”`), t(`Another explanation is possible: ${dot(r.d.alternative)}`)] : [])]);
      if (r.d) add("How the answer changes what you do", [t(`If ${first} could decide: ${dot(r.d.practice)} Then test it in real work: ${dot(r.d.trial)}`), t(`If ${first} could not decide: reopen the finding and check the rule in force before any coaching. ${dot(r.d.sponsor)}`)]);
    }
    for (const r of none) add(`Not a coaching topic: ${r.title}`, [...facts(r.blocked), t(`${first} did not have the authority or a fair chance. The next step belongs to ${a?.owner ?? "the owner of that decision"}.`)]);
    add("Accounts that do not agree", dispute.map(r => t(`${r.title}: do not coach on this until a reviewer has settled it.`, r.mine.map(e => e.id))));
    if (a) add("Your part", [t(`Agreed action: ${dot(a.text)} Owner: ${a.owner}. Sponsor: ${a.sponsor}.`), ...gap.slice(0, 1).flatMap(r => (r.d ? [t(`Support you control: ${dot(r.d.sponsor)}`)] : []))]);
    add("How to check progress", [...(gap[0]?.d ? [t(dot(gap[0].d.evidence_check)), t(`Sign of progress: ${dot(gap[0].d.success)}`)] : []), ...open.map(r => t(`${r.title} is still open. Look for a separate example in ordinary work.`)), ...(a ? [t(`Review on ${day(a.review_date)}. Finishing a task is not proof by itself.`)] : [])]);
    add("Compared with the named role", compare);
  } else {
    add("The decision in front of you", [...incomplete, t(hasTarget && p.readiness ? `${p.employee.name} for ${p.target_role.title}: ${answer}.` : `${p.employee.name}, ${p.current_role.title}: what the reviewed work shows today.`), ...(p.readiness && !incomplete.length && (hasTarget || gap.length + none.length + dispute.length) ? [t(dot(p.readiness.main_reason))] : []), t(`Review state: ${p.result_state}. Only an authorised person can decide about a role.`)]);
    add("What the evidence supports", reqs.map(r => t(`${r.title}: ${STATUS[r.status]}. ${events(r.mine).length ? `${events(r.mine).length} separate event${events(r.mine).length > 1 ? "s" : ""} (${and([...new Set(events(r.mine).map(e => day(e.event_date)))])}). Evidence quality: ${evidenceQuality(r.mine)}.` : "No reviewed event."}`, r.mine.map(e => e.id))));
    add("Results behind it", [...gap.flatMap(r => facts(r.bad)), ...none.flatMap(r => facts(r.blocked))]);
    add("Check the organisation first", [...gap.flatMap(r => { const x = know.explanations.get(r.d?.explanation_pair ?? ""); return x ? [t(`${r.title}. Another cause to rule out: ${dot(x.context_hypothesis)} ${dot(x.comparison)}`)] : [] }), ...none.map(r => t(`${r.title}: the person could not decide. Assign the coverage to ${a?.owner ?? "the owner of that decision"}.`))]);
    add("One case or a pattern", [...p.patterns.filter(x => x.state !== "no_opportunity").map(x => t(`${x.pattern_id} ${x.title ?? ""} (${x.state.replace(/_/g, " ")}, draft for review): ${x.explanation}`, [...x.support_refs, ...x.counter_refs])), t("This is one person’s record. It cannot show a company-wide problem.")]);
    if (a) add("Next step", [t(`${dot(a.text)} Owner: ${a.owner}. Sponsor: ${a.sponsor}. Review: ${day(a.review_date)}.`), ...(p.readiness?.what_would_change_this ? [t(`What would change this conclusion: ${dot(p.readiness.what_would_change_this)}`)] : [])]);
    add("Comparison in detail", compare.slice(1));
    add("Record", [t(`Assessment version ${p.version}, knowledge release ${p.knowledge_release_id}, rules ${[...new Set(p.requirements.flatMap(r => r.rule_ids).filter(x => !x.startsWith("company:")))].join(", ")}${p.requirements.some(r => r.rule_ids.some(x => x.startsWith("company:"))) ? ", plus the company’s own rules" : ""}.`)]);
  }
  return { audience, person: p.employee.name, role: p.current_role.title, target_role: hasTarget ? p.target_role.title : null, as_of: p.created_at, snapshot_id: p.snapshot_id, version: p.version, knowledge_release_id: p.knowledge_release_id, review_state: p.result_state, sections };
}
