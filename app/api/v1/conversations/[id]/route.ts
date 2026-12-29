import { body, handle } from "@/lib/server/http";
import { ApiError } from "@/lib/types";
import type { NoteInput } from "@/lib/types";

type P = { params: Promise<{ id: string }> };

const NOTE_TYPES = new Set([
  "one_to_one",
  "monthly",
  "quarterly",
  "project",
  "other",
]);
const CONV_COLS =
  "id, tenant_id, employee_id, author_user_id, author_role, date, type, text, status";

function validUuid(id: string): string {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    throw new ApiError(404, "Note not found");
  }
  return id;
}

export const GET = (_: Request, { params }: P) =>
  handle(async ({ db }) => {
    const id = validUuid((await params).id);
    const { data, error } = await db
      .from("conversations")
      .select(CONV_COLS)
      .eq("id", id)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) throw new ApiError(404, "Note not found");
    return data;
  });

export const PUT = (req: Request, { params }: P) =>
  handle(async ({ db, user }) => {
    if (!["employee", "manager", "hr"].includes(user.role)) {
      throw new ApiError(403, "You do not have access to this");
    }

    const id = validUuid((await params).id);
    const { data: existing, error: findErr } = await db
      .from("conversations")
      .select(CONV_COLS)
      .eq("id", id)
      .maybeSingle();

    if (findErr) throw new Error(findErr.message);
    if (!existing || existing.author_user_id !== user.id) {
      throw new ApiError(404, "Note not found");
    }
    if (existing.status === "submitted") {
      throw new ApiError(409, "This note was already submitted");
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

    const { data: updated, error: upErr } = await db
      .from("conversations")
      .update({
        employee_id: employeeId,
        date,
        type,
        text,
      })
      .eq("id", id)
      .eq("author_user_id", user.id)
      .eq("status", "draft")
      .select(CONV_COLS)
      .maybeSingle();

    if (upErr) throw new Error(upErr.message);
    if (!updated) throw new ApiError(409, "This note was already submitted");
    return updated;
  });
