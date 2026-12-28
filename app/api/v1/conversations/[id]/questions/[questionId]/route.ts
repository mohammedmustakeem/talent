import { answerQuestion } from "@/lib/ai/service";
import { body, handle } from "@/lib/server/http";
type P = { params: Promise<{ id: string; questionId: string }> };
export const POST = (req: Request, { params }: P) => handle(async c => { const p = await params; return answerQuestion(c, p.id, p.questionId, (await body<{ answer: string | null }>(req)).answer) });
