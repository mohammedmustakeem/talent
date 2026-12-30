import { handle } from "@/lib/server/http";
import { ApiError } from "@/lib/types";
import type { AiUsage } from "@/lib/types";

export const GET = () =>
  handle(async ({ db, user }) => {
    if (user.role !== "admin") {
      throw new ApiError(403, "You do not have access to this");
    }

    const { data, error } = await db
      .from("ai_usage")
      .select(
        "id, at, task, model, input_tokens, output_tokens, cost_usd, latency_ms, ok"
      )
      .eq("tenant_id", user.tenant_id)
      .order("at", { ascending: false })
      .limit(200);

    if (error) throw new Error(error.message);

    return (data ?? []).map(
      (row): AiUsage => ({
        id: String(row.id),
        at: String(row.at),
        task: String(row.task),
        model: String(row.model),
        input_tokens: Number(row.input_tokens ?? 0),
        output_tokens: Number(row.output_tokens ?? 0),
        cost_usd: Number(row.cost_usd ?? 0),
        latency_ms: Number(row.latency_ms ?? 0),
        ok: Boolean(row.ok),
      })
    );
  });
