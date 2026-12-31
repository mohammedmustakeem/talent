// npm run demo-release     makes a second knowledge version for the demo, with ONE changed development tip
// It copies knowledge/handover-d to knowledge/handover-demo. The client's own files are not changed. Upload the two new files on the Admin page.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const from = "knowledge/handover-d", to = "knowledge/handover-demo", m = JSON.parse(readFileSync(`${from}/Master.json`, "utf8")), h = JSON.parse(readFileSync(`${from}/Manifest.json`, "utf8"));
const tip = m.tables.Development.find((d: { competency_id: string; target_level: number }) => d.competency_id === "E07" && d.target_level === 3);
m.release = h.release = `${m.release}-DEMO-${new Date().toISOString().slice(5, 16).replace(/\D/g, "")}`;
tip.assignment = "DEMO CHANGE: At the next service review, each manager hands one routine decision to a team member and watches the first case";
const text = JSON.stringify(m); h.sha256 = { "Master.json": createHash("sha256").update(text).digest("hex") };
mkdirSync(to, { recursive: true }); writeFileSync(`${to}/Master.json`, text); writeFileSync(`${to}/Manifest.json`, JSON.stringify(h));
console.log(`Made ${m.release} in ${to}. Changed: the development tip for E07 at L3. Nothing else.`);
