import { body, handle } from "@/lib/server/http";
import { ApiError } from "@/lib/types";

type P = { params: Promise<{ id: string }> };

/** HR sets the normal next step after this role (NR-01). null = there is none. */
export const PUT = (req: Request, { params }: P) =>
  handle(async ({ db, user }) => {
    if (user.role !== "hr") throw new ApiError(403, "You do not have access to this");
    const id = (await params).id, next = (await body<{ next_role_id: string | null }>(req)).next_role_id || null;
    if (next === id) throw new ApiError(400, "Choose another role");
    if (next) {
      const { data } = await db.from("roles").select("id").eq("id", next).maybeSingle();
      if (!data) throw new ApiError(404, "Role not found");
    }
    const { data: role, error } = await db.from("roles").update({ next_role_id: next }).eq("tenant_id", user.tenant_id).eq("id", id).select("id, title").maybeSingle();
    if (error) throw new Error(error.message);
    if (!role) throw new ApiError(404, "Role not found");
    const { error: auditErr } = await db.from("audit_log").insert({ tenant_id: user.tenant_id, user_id: user.id, action: "set_next_role", target: `${role.title}: ${next ?? "none"}` });
    if (auditErr) throw new Error(auditErr.message);
    return null;
  });
