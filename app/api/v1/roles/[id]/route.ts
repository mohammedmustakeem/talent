import { body, handle } from "@/lib/server/http";
import { ApiError } from "@/lib/types";
import type { RoleRow } from "@/lib/types";

type P = { params: Promise<{ id: string }> };

const RELEVANCES = new Set(["critical", "supporting", "not_applicable"]);
const LEVELS = new Set(["L1", "L2", "L3", "L4"]);

export const GET = (_: Request, { params }: P) =>
  handle(async ({ db }) => {
    const roleId = (await params).id;
    const { data: role, error } = await db
      .from("roles")
      .select("id, tenant_id, title, function, level, version, status, next_role_id")
      .eq("id", roleId)
      .maybeSingle();

    if (error) throw new Error(error.message);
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

    return { ...role, rows: (rows ?? []) as RoleRow[] };
  });

export const PUT = (req: Request, { params }: P) =>
  handle(async ({ db, user }) => {
    if (user.role !== "hr") {
      throw new ApiError(403, "You do not have access to this");
    }

    const roleId = (await params).id;
    const payload = await body<{ rows?: RoleRow[] } | RoleRow[]>(req);
    const incoming = Array.isArray(payload) ? payload : payload?.rows;

    if (!Array.isArray(incoming) || incoming.length !== 48) {
      throw new ApiError(400, "A role needs exactly 48 rows");
    }

    for (const r of incoming) {
      if (
        !r?.competency_id ||
        !r?.title ||
        !RELEVANCES.has(r.relevance) ||
        !LEVELS.has(r.expected_level) ||
        ![1, 2, 3, 4].includes(Number(r.expected_consistency))
      ) {
        throw new ApiError(400, "Invalid competency row");
      }
    }

    if (new Set(incoming.map((r) => r.competency_id)).size !== 48) {
      throw new ApiError(400, "A role needs 48 different competencies");
    }

    const { data: role, error: roleErr } = await db
      .from("roles")
      .select("id, tenant_id, title, function, level, version, status, next_role_id")
      .eq("id", roleId)
      .maybeSingle();

    if (roleErr) throw new Error(roleErr.message);
    if (!role) throw new ApiError(404, "Role not found");

    // Editing an approved role creates a new version and makes it provisional again,
    // preserving the old version's 48 rows in role_rows.
    const nextVersion =
      role.status === "approved" ? role.version + 1 : role.version;

    const rowRecords = incoming.map((r) => ({
      tenant_id: user.tenant_id,
      role_id: role.id,
      role_version: nextVersion,
      competency_id: r.competency_id,
      title: r.title,
      relevance: r.relevance,
      expected_level: r.expected_level,
      expected_consistency: Number(r.expected_consistency),
    }));

    const { error: upsertErr } = await db
      .from("role_rows")
      .upsert(rowRecords, {
        onConflict: "tenant_id,role_id,role_version,competency_id",
      });
    if (upsertErr) throw new Error(upsertErr.message);

    // The rows are saved first, so a failed save never leaves a role without rows.
    if (role.status === "approved") {
      const { error: upRoleErr } = await db
        .from("roles")
        .update({ version: nextVersion, status: "provisional" })
        .eq("tenant_id", user.tenant_id)
        .eq("id", role.id);
      if (upRoleErr) throw new Error(upRoleErr.message);
    }

    const { error: auditErr } = await db.from("audit_log").insert({
      tenant_id: user.tenant_id,
      user_id: user.id,
      action: "save_role",
      target: role.title,
    });
    if (auditErr) throw new Error(auditErr.message);

    return {
      ...role,
      version: nextVersion,
      status: "provisional" as const,
      rows: incoming,
    };
  });
