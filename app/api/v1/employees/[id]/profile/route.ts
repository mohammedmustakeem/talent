import { getProfile } from "@/lib/ai/service";
import { handle } from "@/lib/server/http";
type P = { params: Promise<{ id: string }> };
export const GET = (req: Request, { params }: P) => handle(async c => getProfile(c, (await params).id, new URL(req.url).searchParams.get("target_role_id") ?? ""));
