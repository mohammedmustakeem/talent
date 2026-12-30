// npm run mvp-scope    writes knowledge/handover-d/mvp.json: only the RAG records that the MVP uses (confidential, ignored by git)
import { readFileSync, writeFileSync } from "node:fs";
import { checkMaster } from "../lib/ai/master";
import { mvpRecords } from "../lib/ai/mvp-scope";
import { roles } from "../lib/mock-data";
import { riya } from "./benchmark-riya";
const dir = "knowledge/handover-d", c = checkMaster(readFileSync(`${dir}/Master.json`, "utf8"), readFileSync(`${dir}/Manifest.json`, "utf8"));
if (c.errors.length) { console.error(c.errors); process.exit(1) }
const needs = [...roles, riya.role].flatMap(r => r.rows.filter(x => x.relevance === "critical").map(x => ({ competency_id: x.competency_id === "C03" && r.id === "role_wfp" ? "C06" : x.competency_id, level: x.expected_level })));
const uniq = [...new Map(needs.map(n => [`${n.competency_id}-${n.level}`, n])).values()].sort((a, b) => (a.competency_id + a.level).localeCompare(b.competency_id + b.level)), records = mvpRecords(c.records, uniq);
writeFileSync(`${dir}/mvp.json`, JSON.stringify({ release: c.release, needs: uniq, records }, null, 1));
const n: Record<string, number> = {}; for (const r of records) n[r.kind] = (n[r.kind] ?? 0) + 1;
console.table(n); console.log(`${records.length} of ${c.records.length} records. Skills and levels: ${uniq.map(x => `${x.competency_id}-${x.level}`).join(", ")}`);
