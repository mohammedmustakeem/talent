import { addManualEvidence, getEvidence } from "@/lib/ai/service";
import { body, handle } from "@/lib/server/http";
import type { ManualEvidence } from "@/lib/types";
type P = { params: Promise<{ id: string }> };
export const GET = (_: Request, { params }: P) => handle(async c => getEvidence(c, (await params).id));
export const POST = (req: Request, { params }: P) => handle(async c => addManualEvidence(c, (await params).id, (await body<{ items: ManualEvidence[] }>(req)).items));
