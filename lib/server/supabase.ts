// SERVER ONLY. Use userClient() in every API: the database then blocks anything this person may not see.
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export async function userClient() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: { getAll: () => store.getAll(), setAll: list => { try { list.forEach(c => store.set(c.name, c.value, c.options)) } catch { /* called from a page: nothing to write */ } } },
  });
}
// Skips all access rules. Only the AI service and the seed script may use this.
export const adminClient = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
