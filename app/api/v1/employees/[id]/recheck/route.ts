import { recheck } from "@/lib/ai/service";
import { body, handle } from "@/lib/server/http";
type P = { params: Promise<{ id: string }> };
export const POST = (req: Request, { params }: P) => handle(async c => recheck(c, (await params).id, (await body<{ role_id: string }>(req)).role_id));
