import { handle } from "@/lib/server/http";
import type { RoleRow } from "@/lib/types";

export const GET = () =>
  handle(async ({ db }) => {
    const { data: roles, error: rolesErr } = await db
      .from("roles")
      .select("id, tenant_id, title, function, level, version, status, next_role_id")
      .order("id");

    if (rolesErr) throw new Error(rolesErr.message);
    if (!roles || roles.length === 0) return [];

    // Page role_rows in 1000-row batches so additional role versions never truncate rows.
    const allRows: Array<
      RoleRow & { role_id: string; role_version: number }
    > = [];
    for (let from = 0; ; from += 1000) {
      const { data: batch, error: rowsErr } = await db
        .from("role_rows")
        .select(
          "role_id, role_version, competency_id, title, relevance, expected_level, expected_consistency"
        )
        .order("role_id")
        .order("role_version")
        .order("competency_id")
        .range(from, from + 999);

      if (rowsErr) throw new Error(rowsErr.message);
      if (!batch || batch.length === 0) break;
      allRows.push(
        ...(batch as Array<RoleRow & { role_id: string; role_version: number }>)
      );
      if (batch.length < 1000) break;
    }

    return roles.map((r) => ({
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
