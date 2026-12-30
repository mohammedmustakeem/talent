import { body, handle } from "@/lib/server/http";
import { presentSnapshot, type SnapshotRow } from "@/lib/server/present-profile";
import { ApiError } from "@/lib/types";
import type { DecisionInput } from "@/lib/types";

const DECISIONS = new Set(["approve", "revise", "reject", "defer"]);

function isUuid(x: string): boolean {
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
}

export const POST = (req: Request) =>
  handle(async ({ db, user }) => {
    if (user.role !== "hr") {
      throw new ApiError(403, "You do not have access to this");
    }

    const input = await body<Partial<DecisionInput>>(req);
    const employeeId = String(input.employee_id ?? "").trim();
    const snapshotId = String(input.snapshot_id ?? "").trim();
    const decision = String(input.decision ?? "").trim();
    const reason = String(input.reason ?? "").trim();
    const expectedVersion = input.expected_version;

    if (!employeeId) throw new ApiError(400, "Employee is required");
    if (!DECISIONS.has(decision)) throw new ApiError(400, "Invalid decision");
    if (!reason) throw new ApiError(400, "A reason is required");
    if (!isUuid(snapshotId)) throw new ApiError(404, "Result not found");

    const { data: emp, error: empErr } = await db
      .from("employees")
      .select("id")
      .eq("tenant_id", user.tenant_id)
      .eq("id", employeeId)
      .maybeSingle();

    if (empErr) throw new Error(empErr.message);
    if (!emp) throw new ApiError(404, "Employee not found");

    const { data: snap, error: snapErr } = await db
      .from("snapshots")
      .select("id, tenant_id, employee_id, target_role_id, version, created_at, result")
      .eq("id", snapshotId)
      .eq("employee_id", employeeId)
      .maybeSingle();

    if (snapErr) throw new Error(snapErr.message);
    if (!snap) throw new ApiError(404, "Result not found");

    const { data: latest, error: latestErr } = await db
      .from("snapshots")
      .select("version")
      .eq("tenant_id", user.tenant_id)
      .eq("employee_id", employeeId)
      .eq("target_role_id", snap.target_role_id)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestErr) throw new Error(latestErr.message);

    if (
      typeof expectedVersion !== "number" ||
      snap.version !== expectedVersion ||
      !latest ||
      latest.version !== expectedVersion
    ) {
      throw new ApiError(409, "A newer result exists. Reload and try again.");
    }

    const { error: decErr } = await db.from("decisions").insert({
      tenant_id: user.tenant_id,
      snapshot_id: snap.id,
      decision,
      reason,
      decided_by: user.id,
    });
    if (decErr) throw new Error(decErr.message);

    const { error: auditErr } = await db.from("audit_log").insert({
      tenant_id: user.tenant_id,
      user_id: user.id,
      action: `decision_${decision}`,
      target: `${snap.id}: ${reason}`,
    });
    if (auditErr) throw new Error(auditErr.message);

    return presentSnapshot(db, user, snap as SnapshotRow);
  });
