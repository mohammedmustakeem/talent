import { rollbackRelease } from "@/lib/ai/service";
import { handle } from "@/lib/server/http";
export const POST = () => handle(rollbackRelease);
