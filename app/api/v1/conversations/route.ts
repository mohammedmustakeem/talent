import { body, handle } from "@/lib/server/http";
import { ApiError } from "@/lib/types";
import type { NoteInput } from "@/lib/types";

const NOTE_TYPES = new Set([
  "one_to_one",
  "monthly",
  "quarterly",
  "project",
  "other",
]);
const CONV_COLS =
  "id, tenant_id, employee_id, author_user_id, author_role, date, type, text, status";

export const POST = (req: Request) =>
  handle(async ({ db, user }) => {
    if (!["employee", "manager", "hr"].includes(user.role)) {
      throw new ApiError(403, "You do not have access to this");
    }

    const input = await body<Partial<NoteInput>>(req);
    const employeeId = String(input.employee_id ?? "").trim();
    const date = String(input.date ?? "").trim();
    const type = String(input.type ?? "").trim();
    const text = typeof input.text === "string" ? input.text : "";

    if (!employeeId) throw new ApiError(400, "Employee is required");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new ApiError(400, "Date is required");
    }
    if (!NOTE_TYPES.has(type)) {
      throw new ApiError(400, "Invalid note type");
    }

    const { data: emp, error: empErr } = await db
      .from("employees")
      .select("id")
      .eq("tenant_id", user.tenant_id)
      .eq("id", employeeId)
      .maybeSingle();

    if (empErr) throw new Error(empErr.message);
    if (!emp) throw new ApiError(404, "Employee not found");

    const { data, error } = await db
      .from("conversations")
      .insert({
        tenant_id: user.tenant_id,
        employee_id: employeeId,
        author_user_id: user.id,
        author_role: user.role,
        date,
        type,
        text,
        status: "draft",
      })
      .select(CONV_COLS)
      .single();

    if (error) throw new Error(error.message);
    return data;
  });
