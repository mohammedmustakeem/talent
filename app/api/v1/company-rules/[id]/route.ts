import { setCompanyRule } from "@/lib/ai/service";
import { body, handle } from "@/lib/server/http";
export const maxDuration = 60;
type P = { params: Promise<{ id: string }> };
export const PUT = (req: Request, { params }: P) => handle(async c => setCompanyRule(c, (await params).id, (await body<{ status: "approved" | "retired" }>(req)).status));
