import { currentUser } from "@/lib/server/me";

export const GET = async (_: Request) => Response.json(await currentUser());
