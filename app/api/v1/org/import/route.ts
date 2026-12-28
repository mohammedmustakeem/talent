import { body, handle } from "@/lib/server/http";
import { ApiError } from "@/lib/types";
import type { ImportError } from "@/lib/types";

const HEAD = "employee_id,name,manager_id,role_id,location";

export const POST = (req: Request) =>
  handle(async ({ db, user }) => {
    if (user.role !== "hr") {
      throw new ApiError(403, "You do not have access to this");
    }

    const dryRun =
      new URL(req.url).searchParams.get("dry_run") !== "false";
    const { text } = await body<{ text?: string }>(req);
    const trimmed = String(text ?? "").trim();
    const lines = trimmed ? trimmed.split(/\r?\n/) : [];

    if (!lines.length || lines[0].trim() !== HEAD) {
      throw new ApiError(400, `First line must be: ${HEAD}`);
    }

    const rows = lines.slice(1).map((l, i) => {
      const [eid = "", name = "", mgr = "", rid = "", location = ""] = l
        .split(",")
        .map((x) => x.trim());
      return { row: i + 2, eid, name, mgr, rid, location };
    });

    const [empRes, roleRes] = await Promise.all([
      db
        .from("employees")
        .select("id, manager_id")
        .eq("tenant_id", user.tenant_id),
      db.from("roles").select("id").eq("tenant_id", user.tenant_id),
    ]);

    if (empRes.error) throw new Error(empRes.error.message);
    if (roleRes.error) throw new Error(roleRes.error.message);

    const own = empRes.data ?? [];
    const ownIds = new Set(own.map((e) => e.id));
    const roleIds = new Set((roleRes.data ?? []).map((r) => r.id));

    const boss = new Map<string, string>(
      own.map((e) => [e.id, e.manager_id ?? ""])
    );
    for (const r of rows) {
      boss.set(r.eid, r.mgr);
    }

    const errors: ImportError[] = [];
    const seen = new Set<string>();

    for (const r of rows) {
      if (!r.eid) {
        errors.push({
          row: r.row,
          field: "employee_id",
          reason: "Employee ID is empty",
        });
      }
      if (!r.name) {
        errors.push({
          row: r.row,
          field: "name",
          reason: "Name is empty",
        });
      }
      if (seen.has(r.eid)) {
        errors.push({
          row: r.row,
          field: "employee_id",
          reason: `Duplicate employee ID ${r.eid}`,
        });
      }
      seen.add(r.eid);

      if (r.mgr && !boss.has(r.mgr)) {
        errors.push({
          row: r.row,
          field: "manager_id",
          reason: `Manager ${r.mgr} does not exist`,
        });
      }
      if (!roleIds.has(r.rid)) {
        errors.push({
          row: r.row,
          field: "role_id",
          reason: `Role ${r.rid} does not exist`,
        });
      }

      const path = new Set<string>();
      let at = r.eid;
      while (at && !path.has(at)) {
        path.add(at);
        at = boss.get(at) ?? "";
      }
      if (at && at === r.eid) {
        errors.push({
          row: r.row,
          field: "manager_id",
          reason: "Reporting loop",
        });
      }
    }

    const created = rows.filter((r) => !ownIds.has(r.eid)).length;
    const committed = !dryRun && errors.length === 0;

    if (committed && rows.length > 0) {
      const payload = rows.map((r) => ({
        id: r.eid,
        tenant_id: user.tenant_id,
        name: r.name,
        manager_id: r.mgr || null,
        role_id: r.rid,
        location: r.location,
      }));

      const { error: upsertErr } = await db
        .from("employees")
        .upsert(payload, { onConflict: "tenant_id,id" });
      if (upsertErr) throw new Error(upsertErr.message);

      const { error: auditErr } = await db.from("audit_log").insert({
        tenant_id: user.tenant_id,
        user_id: user.id,
        action: "import_employees",
        target: `${rows.length} rows`,
      });
      if (auditErr) throw new Error(auditErr.message);
    }

    return {
      total: rows.length,
      errors,
      created,
      updated: rows.length - created,
      committed,
    };
  });
