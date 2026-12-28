import { handle } from "@/lib/server/http";

export const GET = () =>
  handle(async ({ db }) => {
    const { data, error } = await db
      .from("employees")
      .select("id, tenant_id, name, manager_id, role_id, location")
      .order("id");
    if (error) throw new Error(error.message);
    return data ?? [];
  });
