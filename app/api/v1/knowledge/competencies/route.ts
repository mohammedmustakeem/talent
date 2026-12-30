import { listCompetencies } from "@/lib/ai/service";
import { handle } from "@/lib/server/http";
export const GET = (_: Request) => handle(listCompetencies);
