import { listPrerequisites, setPrerequisite } from "@/lib/ai/service";
import { body, handle } from "@/lib/server/http";
type P = { params: Promise<{ id: string }> };
export const GET = (req: Request, { params }: P) => handle(async c => listPrerequisites(c, (await params).id, new URL(req.url).searchParams.get("role_id") ?? ""));
export const PUT = (req: Request, { params }: P) => handle(async c => { const b = await body<{ role_id: string; prerequisite_id: string; state: "met" | "not_met" | "unknown" }>(req); return setPrerequisite(c, (await params).id, b.role_id, b.prerequisite_id, b.state) });
