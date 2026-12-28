import { listReleases } from "@/lib/ai/service";
import { handle } from "@/lib/server/http";
export const GET = () => handle(listReleases);
