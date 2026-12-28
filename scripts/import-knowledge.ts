// npm run knowledge -- knowledge/demo-rag            checks the folder and loads it as "staged"
// npm run knowledge -- knowledge/demo-rag --activate  also makes it active
import { createClient } from "@supabase/supabase-js";
import { importRelease } from "../lib/ai/knowledge";
import { loadKnowledge } from "../lib/ai/knowledge-files";
const path = process.argv[2]; if (!path) throw new Error("Give the knowledge folder");
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
async function main() {
  const file = loadKnowledge(path), r = await importRelease(admin, file);
  console.log(`${file.release_id}: ${r.accepted.length} accepted, ${r.rejected} problems`); const kinds: Record<string, number> = {}; r.accepted.forEach(x => { kinds[x.kind] = (kinds[x.kind] ?? 0) + 1 }); console.log("  " + Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(", ")); r.errors.forEach(e => console.log("  PROBLEM", e)); r.warnings.forEach(w => console.log("  note", w));
  if (process.argv.includes("--activate")) { if (r.rejected) throw new Error("Not activated: fix the problems first"); const { error } = await admin.rpc("activate_release", { rid: file.release_id }); if (error) throw new Error(error.message); console.log("Active now") }
}
main().catch(e => { console.error(e.message); process.exit(1) });
