import { after } from "next/server";
import { runJob, startAnalysis } from "@/lib/ai/service";
import { handle } from "@/lib/server/http";
export const maxDuration = 60;
type P = { params: Promise<{ id: string }> };
export const POST = (_: Request, { params }: P) => handle(async c => {
  const { job, isNew } = await startAnalysis(c, (await params).id);
  if (isNew) after(() => runJob(c.admin, job.id)); // the person gets the job at once, the AI works afterwards
  return job;
});
