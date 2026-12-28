import { userClient } from "@/lib/server/supabase";

export async function POST() {
  await (await userClient()).auth.signOut({ scope: "local" });
  return Response.json(null);
}
