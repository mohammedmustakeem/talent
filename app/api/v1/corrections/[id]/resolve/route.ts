import { resolveCorrection } from "@/lib/ai/service";
import { body, handle } from "@/lib/server/http";
type P = { params: Promise<{ id: string }> };
export const POST = (req: Request, { params }: P) => handle(async c => { const b = await body<{ accept: boolean; effect?: "no_authority" | "wrong_evidence"; decided_by?: string }>(req); return resolveCorrection(c, (await params).id, b.accept, b.effect, b.decided_by) });
