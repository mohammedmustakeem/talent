import { userClient } from "@/lib/server/supabase";
import type { User } from "@/lib/types";

export async function currentUser(): Promise<User | null> {
  const db = await userClient(), { data } = await db.auth.getUser();
  if (!data.user) return null;
  const [{ data: me }, { data: company }] = [await db.from("app_users").select("id, tenant_id, employee_id, name, role").eq("id", data.user.id).maybeSingle(), await db.from("tenants").select("name").maybeSingle()];
  return me && { ...me, tenant_name: company?.name ?? "", email: data.user.email ?? "" } as User;
}
