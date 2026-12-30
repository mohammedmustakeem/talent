import { proposeRole } from "@/lib/ai/service";
import { body, handle } from "@/lib/server/http";
import type { Level } from "@/lib/types";
export const POST = (req: Request) => handle(async c => proposeRole(c, await body<{ title: string; function: string; level: Level }>(req)));
