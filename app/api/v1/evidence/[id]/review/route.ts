import { reviewEvidence } from "@/lib/ai/service";
import { body, handle } from "@/lib/server/http";
import type { ReviewInput } from "@/lib/types";
type P = { params: Promise<{ id: string }> };
export const POST = (req: Request, { params }: P) => handle(async c => reviewEvidence(c, (await params).id, await body<ReviewInput>(req)));
