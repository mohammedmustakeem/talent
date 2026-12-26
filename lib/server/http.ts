// SERVER ONLY. Wrap every API route in handle(): it checks the login and turns errors into { error } with the right status.
import { ApiError } from "../types";
import type { AiContext, AppUser } from "../ai/service";
import { adminClient, userClient } from "./supabase";

export async function getContext(): Promise<AiContext> {
  const db = await userClient(), { data } = await db.auth.getUser();
  if (!data.user) throw new ApiError(401, "Please log in");
  const { data: user } = await db.from("app_users").select("id, tenant_id, employee_id, name, role").eq("id", data.user.id).maybeSingle();
  if (!user) throw new ApiError(403, "This login is not linked to a company");
  return { db, admin: adminClient(), user: user as AppUser };
}
export async function handle(work: (ctx: AiContext) => Promise<unknown>): Promise<Response> {
  try { return Response.json((await work(await getContext())) ?? null) }
  catch (e) {
    if (e instanceof ApiError) return Response.json({ error: e.message }, { status: e.status });
    if (e && typeof e === "object" && "digest" in e) throw e; // Next.js uses these errors itself
    console.error(e); return Response.json({ error: "Something went wrong" }, { status: 500 });
  }
}
export async function body<T>(req: Request): Promise<T> { try { return (await req.json()) as T } catch { throw new ApiError(400, "The request is not valid JSON") } }
