import { handle } from "@/lib/server/http";
import { ApiError } from "@/lib/types";
import type { AuditEvent } from "@/lib/types";

export const GET = () =>
  handle(async ({ db, user }) => {
    if (user.role !== "admin" && user.role !== "hr") {
      throw new ApiError(403, "You do not have access to this");
    }

    const { data, error } = await db
      .from("audit_log")
      .select("id, at, user_id, action, target")
      .eq("tenant_id", user.tenant_id)
      .order("at", { ascending: false })
      .order("id", { ascending: false })
      .limit(200);

    if (error) throw new Error(error.message);

    return (data ?? []).map(
      (row): AuditEvent => ({
        id: String(row.id),
        at: String(row.at),
        actor: row.user_id === user.id ? user.name : String(row.user_id),
        action: String(row.action),
        target: String(row.target),
      })
    );
  });
