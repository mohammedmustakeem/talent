import { handle } from "@/lib/server/http";
import type { RoleRow } from "@/lib/types";

export const GET = () =>
  handle(async ({ db }) => {
    const { data: roles, error } = await db
      .from("roles")
      .select("id, tenant_id, title, function, level, version, status, next_role_id")
      .order("id");
    if (error) throw new Error(error.message);

    // Only the current 48 rows of each role. Reading all versions at once would pass the limit of 1000 rows.
    return Promise.all(
      (roles ?? []).map(async (r) => {
        const { data, error: rowsErr } = await db
          .from("role_rows")
          .select("competency_id, title, relevance, expected_level, expected_consistency")
          .eq("role_id", r.id)
          .eq("role_version", r.version)
          .order("competency_id");
        if (rowsErr) throw new Error(rowsErr.message);
        return { ...r, rows: (data ?? []) as RoleRow[] };
      })
    );
  });
