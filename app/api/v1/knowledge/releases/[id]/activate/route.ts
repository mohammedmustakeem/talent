import { activateRelease } from "@/lib/ai/service";
import { handle } from "@/lib/server/http";
type P = { params: Promise<{ id: string }> };
export const POST = (_: Request, { params }: P) => handle(async c => activateRelease(c, (await params).id));
