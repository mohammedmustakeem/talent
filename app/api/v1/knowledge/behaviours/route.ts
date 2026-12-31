import { listBehaviours } from "@/lib/ai/service";
import { handle } from "@/lib/server/http";
export const GET = (req: Request) => handle(async c => { const q = new URL(req.url).searchParams; return listBehaviours(c, q.get("competency_id") ?? "", q.get("level") ?? "") });
