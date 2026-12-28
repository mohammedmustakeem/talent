import { getJob } from "@/lib/ai/service";
import { handle } from "@/lib/server/http";
type P = { params: Promise<{ id: string }> };
export const GET = (_: Request, { params }: P) => handle(async c => getJob(c, (await params).id));
