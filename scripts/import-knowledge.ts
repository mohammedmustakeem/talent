// npm run knowledge -- knowledge/handover-d             checks Master.json against Manifest.json and loads it as "staged"
// npm run knowledge -- knowledge/handover-d --activate  also makes it active
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { importMaster, UsedRelease } from "../lib/ai/master";
const dir = process.argv[2]; if (!dir) { console.error("Give the knowledge folder"); process.exit(1) }
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
async function main() {
  const r = await importMaster(admin, readFileSync(`${dir}/Master.json`, "utf8"), readFileSync(`${dir}/Manifest.json`, "utf8")).catch(e => { if (e instanceof UsedRelease) { console.log(e.message, "Nothing was changed."); return null } throw e }); if (!r) return;
  console.table(r.tables); const sum = (k: "received" | "accepted" | "quarantined" | "rejected") => r.tables.reduce((n, t) => n + t[k], 0);
  console.log(`${r.release}: received ${sum("received")}, accepted ${sum("accepted")}, quarantined ${sum("quarantined")}, rejected ${sum("rejected")}. Production allowed by the client: ${r.production_enabled ? "yes" : "no"}`); r.errors.forEach(e => console.log("  PROBLEM", e));
  if (process.argv.includes("--activate")) { if (r.errors.length) throw new Error("Not activated: fix the problems first"); const { error } = await admin.rpc("activate_release", { rid: r.release }); if (error) throw new Error(error.message); console.log("Active now") }
}
main().catch(e => { console.error(e.message); process.exit(1) });
