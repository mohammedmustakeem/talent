import { listReleases, uploadRelease } from "@/lib/ai/service";
import { body, handle } from "@/lib/server/http";
export const maxDuration = 60;
export const GET = (_: Request) => handle(listReleases);
export const POST = (req: Request) => handle(async c => { const b = await body<{ master: string; manifest: string }>(req); return uploadRelease(c, b.master, b.manifest) });
