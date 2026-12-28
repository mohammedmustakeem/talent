import { handle } from "@/lib/server/http";
import type { RoleRow } from "@/lib/types";

export const GET = () =>
  handle(async ({ db }) => {
    const [rolesRes, rowsRes] = await Promise.all([
      db
        .from("roles")
        .select("id, tenant_id, title, function, level, version, status")
        .order("id"),
      db
        .from("role_rows")
        .select(
          "role_id, role_version, competency_id, title, relevance, expected_level, expected_consistency"
        )
        .order("competency_id"),
    ]);

    if (rolesRes.error) throw new Error(rolesRes.error.message);
    if (rowsRes.error) throw new Error(rowsRes.error.message);

    const allRows = rowsRes.data ?? [];
    return (rolesRes.data ?? []).map((r) => ({
      ...r,
      rows: allRows
        .filter((row) => row.role_id === r.id && row.role_version === r.version)
        .map(
          ({
            competency_id,
            title,
            relevance,
            expected_level,
            expected_consistency,
          }) =>
            ({
              competency_id,
              title,
              relevance,
              expected_level,
              expected_consistency,
            }) as RoleRow
        ),
    }));
  });
