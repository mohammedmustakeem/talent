// The ONLY place that talks to an AI company. Default: Groq. Any company with an OpenAI-style API works by setting AI_BASE_URL.
export interface ModelReply { text: string; model: string; input_tokens: number; output_tokens: number; cost_usd: number }
export type CallModel = (prompt: { system: string; user: string; schema: object }) => Promise<ModelReply>;

// Groq list price in USD per 1M tokens [input, output], checked 26 Dec 2026. The free plan is not charged; the log shows what it would cost.
const PRICES: Record<string, [number, number]> = { "openai/gpt-oss-120b": [0.33, 0.71], "openai/gpt-oss-20b": [0.17, 0.36], "qwen/qwen3.8-27b": [0.8, 4] };
const MAX_WAIT_S = 20;

export const callModel: CallModel = async ({ system, user, schema }) => {
  const key = process.env.AI_API_KEY?.trim(), model = process.env.AI_MODEL?.trim(), base = process.env.AI_BASE_URL?.trim() || "https://api.groq.com/openai/v1";
  if (!key || !model) throw new Error("AI_API_KEY or AI_MODEL is missing in .env.local");
  for (let waited = false; ; waited = true) {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({ model, temperature: 0, max_completion_tokens: 4000, messages: [{ role: "system", content: system }, { role: "user", content: user }], response_format: { type: "json_schema", json_schema: { name: "evidence", strict: true, schema } } }),
    });
    if (res.status === 429 && !waited) { // free plan limit: wait once if it is short
      const s = Number(res.headers.get("retry-after")); if (s > 0 && s <= MAX_WAIT_S) { await new Promise(r => setTimeout(r, s * 1000)); continue }
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(res.status === 401 ? "The AI key is wrong" : res.status === 429 ? "The AI limit is used up for now. Try again later." : `AI error ${res.status}: ${data?.error?.message ?? "unknown"}`);
    const text = data?.choices?.[0]?.message?.content; if (typeof text !== "string") throw new Error("The AI sent an empty reply");
    const input_tokens = data.usage?.prompt_tokens ?? 0, output_tokens = data.usage?.completion_tokens ?? 0, [i, o] = PRICES[model] ?? [0, 0];
    return { text, model, input_tokens, output_tokens, cost_usd: (input_tokens * i + output_tokens * o) / 1e6 };
  }
};
