import { handle } from "@/lib/server/http";
import { ApiError } from "@/lib/types";
import type { RoleRow } from "@/lib/types";

type P = { params: Promise<{ id: string }> };

export const POST = (_: Request, { params }: P) =>
  handle(async ({ db, user }) => {
    if (user.role !== "hr") {
      throw new ApiError(403, "You do not have access to this");
    }

    const roleId = (await params).id;
    const { data: role, error: roleErr } = await db
      .from("roles")
      .select("id, tenant_id, title, function, level, version, status, next_role_id")
      .eq("id", roleId)
      .maybeSingle();

    if (roleErr) throw new Error(roleErr.message);
    if (!role) throw new ApiError(404, "Role not found");

    const { data: rows, error: rowsErr } = await db
      .from("role_rows")
      .select(
        "competency_id, title, relevance, expected_level, expected_consistency"
      )
      .eq("role_id", role.id)
      .eq("role_version", role.version)
      .order("competency_id");

    if (rowsErr) throw new Error(rowsErr.message);
    const typedRows = (rows ?? []) as RoleRow[];

    if (!typedRows.some((x) => x.relevance === "critical")) {
      throw new ApiError(400, "Mark at least one competency as critical");
    }

    const { data: updatedRole, error: upErr } = await db
      .from("roles")
      .update({ status: "approved" })
      .eq("tenant_id", user.tenant_id)
      .eq("id", role.id)
      .eq("version", role.version)
      .select("id")
      .maybeSingle();
    if (upErr) throw new Error(upErr.message);
    if (!updatedRole) throw new ApiError(409, "Role changed. Reload and try again.");

    const { error: auditErr } = await db.from("audit_log").insert({
      tenant_id: user.tenant_id,
      user_id: user.id,
      action: "approve_role",
      target: `${role.title} v${role.version}`,
    });
    if (auditErr) throw new Error(auditErr.message);

    return {
      ...role,
      status: "approved" as const,
      rows: typedRows,
    };
  });
