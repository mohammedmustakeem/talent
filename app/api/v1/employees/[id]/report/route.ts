import { getReport } from "@/lib/ai/service";
import { handle } from "@/lib/server/http";
import type { Audience } from "@/lib/types";
type P = { params: Promise<{ id: string }> };
export const GET = (req: Request, { params }: P) => handle(async c => { const q = new URL(req.url).searchParams; return getReport(c, (await params).id, (q.get("audience") ?? "employee") as Audience, q.get("target_role_id")) });
