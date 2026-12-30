// The part of the Master RAG that the MVP really reads. The full Master.json stays the only file that is imported; this is a view of it for reading and testing.
import { ENABLED_PATTERNS } from "./config";
type Rec = { kind: string; id: string; data: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Need = { competency_id: string; level: string };
/** Always complete, because a role has 48 rows and every skill can be used in a note or a role. */
const WHOLE = ["Competencies", "Nudges", "Role seed expectations"], SETTINGS_USED = ["CFG-01", "CFG-02", "CFG-07"];
export function mvpRecords(all: Rec[], needs: Need[]): Rec[] {
  const keys = new Set(needs.map(n => `${n.competency_id}-${n.level}`)), patterns = new Set(ENABLED_PATTERNS), pairs = new Set(all.filter(r => r.kind === "Diagnosis" && keys.has(r.id)).map(r => r.data.explanation_pair));
  return all.filter(({ kind, id, data: d }) => WHOLE.includes(kind) || (["Level anchors", "Diagnosis"].includes(kind) && keys.has(id)) || (kind === "Development" && keys.has(`${d.competency_id}-L${d.target_level}`)) || (kind === "Behaviours" && keys.has(d.anchor_id))
    || (["Intelligence patterns", "Pattern guidance", "Pattern signals"].includes(kind) && patterns.has(d.pattern_id)) || (kind === "Competing explanations" && pairs.has(id)) || (kind === "Policy config" && SETTINGS_USED.includes(id)));
}
