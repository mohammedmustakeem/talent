import { handle } from "@/lib/server/http";
import { ApiError } from "@/lib/types";

export const GET = () =>
  handle(async ({ db, user }) => {
    if (user.role !== "admin") throw new ApiError(403, "You do not have access to this");
    const { data, error } = await db.from("ai_usage").select("id, at, task, model, input_tokens, output_tokens, cost_usd, latency_ms, ok").order("at", { ascending: false }).limit(200);
    if (error) throw new Error(error.message);
    return (data ?? []).map((x) => ({ ...x, cost_usd: Number(x.cost_usd) }));
  });
