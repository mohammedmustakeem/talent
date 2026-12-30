import { handle } from "@/lib/server/http";
import { ApiError } from "@/lib/types";

export const GET = () =>
  handle(async ({ db, admin, user }) => {
    if (!["admin", "hr"].includes(user.role)) throw new ApiError(403, "You do not have access to this");
    const { data, error } = await db.from("audit_log").select("id, at, user_id, action, target").order("id", { ascending: false }).limit(200);
    if (error) throw new Error(error.message);
    const { data: people, error: e2 } = await admin.from("app_users").select("id, name").eq("tenant_id", user.tenant_id);
    if (e2) throw new Error(e2.message);
    const names = new Map((people ?? []).map((p) => [p.id, p.name]));
    // An admin sees that something happened, but not the text of a decision or a correction about a person.
    return (data ?? []).map((x) => ({ id: String(x.id), at: x.at, actor: names.get(x.user_id) ?? "Former user", action: x.action, target: user.role === "admin" ? x.target.split(":")[0] : x.target }));
  });
