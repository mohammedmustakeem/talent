import { currentUser } from "@/lib/server/me";
import { userClient } from "@/lib/server/supabase";

export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({}));
  const { error } = await (await userClient()).auth.signInWithPassword({ email: String(email ?? "").trim(), password: String(password ?? "") });
  if (error) return Response.json({ error: "Email or password is wrong" }, { status: 401 });
  const user = await currentUser();
  return user ? Response.json(user) : Response.json({ error: "This login is not linked to a company" }, { status: 403 });
}
