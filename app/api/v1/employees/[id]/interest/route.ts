import { body, handle } from "@/lib/server/http";
import { presentSnapshot, type SnapshotRow } from "@/lib/server/present-profile";
import { ApiError } from "@/lib/types";
import type { Interest } from "@/lib/types";

type P = { params: Promise<{ id: string }> };

const INTERESTS = new Set(["interested", "not_now", "undecided"]);

export const PUT = (req: Request, { params }: P) =>
  handle(async ({ db, user }) => {
    const employeeId = (await params).id;

    const { data: emp, error: empErr } = await db
      .from("employees")
      .select("id")
      .eq("tenant_id", user.tenant_id)
      .eq("id", employeeId)
      .maybeSingle();

    if (empErr) throw new Error(empErr.message);
    if (!emp) throw new ApiError(404, "Employee not found");

    if (user.employee_id !== employeeId) {
      throw new ApiError(403, "Only the employee can set this");
    }

    const input = await body<{ target_role_id?: string; interest?: Interest }>(
      req
    );
    const targetRoleId = String(input.target_role_id ?? "").trim();
    const interest = input.interest ?? null;

    if (!targetRoleId) throw new ApiError(400, "Target role is required");
    if (interest !== null && !INTERESTS.has(interest)) {
      throw new ApiError(400, "Invalid interest");
    }

    const { data: role, error: roleErr } = await db
      .from("roles")
      .select("id")
      .eq("tenant_id", user.tenant_id)
      .eq("id", targetRoleId)
      .maybeSingle();

    if (roleErr) throw new Error(roleErr.message);
    if (!role) throw new ApiError(404, "Role not found");

    const { error: upErr } = await db.from("interests").upsert(
      {
        tenant_id: user.tenant_id,
        employee_id: employeeId,
        target_role_id: targetRoleId,
        interest,
      },
      { onConflict: "tenant_id,employee_id,target_role_id" }
    );
    if (upErr) throw new Error(upErr.message);

    const { data: snap, error: snapErr } = await db
      .from("snapshots")
      .select(
        "id, tenant_id, employee_id, target_role_id, version, created_at, result"
      )
      .eq("tenant_id", user.tenant_id)
      .eq("employee_id", employeeId)
      .eq("target_role_id", targetRoleId)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (snapErr) throw new Error(snapErr.message);
    if (!snap) {
      return { employee_id: employeeId, target_role_id: targetRoleId, interest };
    }

    return presentSnapshot(db, user, snap as SnapshotRow);
  });
