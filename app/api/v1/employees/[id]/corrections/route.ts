import { body, handle } from "@/lib/server/http";
import { ApiError } from "@/lib/types";

type P = { params: Promise<{ id: string }> };

export const POST = (req: Request, { params }: P) =>
  handle(async ({ db, user }) => {
    const employeeId = (await params).id;

    const { data: emp, error: empErr } = await db
      .from("employees")
      .select("id")
      .eq("tenant_id", user.tenant_id)
      .eq("id", employeeId)
      .maybeSingle();

    if (empErr) throw new Error(empErr.message);
    if (!emp) throw new ApiError(404, "Employee not found");

    if (user.employee_id !== employeeId) {
      throw new ApiError(403, "Only the employee can ask for a correction");
    }

    const input = await body<{ competency_id?: string; text?: string }>(req);
    const competencyId = String(input.competency_id ?? "").trim();
    const text = String(input.text ?? "").trim();

    if (!competencyId) throw new ApiError(400, "Competency is required");
    if (!text) throw new ApiError(400, "Explain what is wrong");

    const { data, error } = await db
      .from("corrections")
      .insert({
        tenant_id: user.tenant_id,
        employee_id: employeeId,
        competency_id: competencyId,
        text,
        status: "open",
      })
      .select("id, employee_id, competency_id, text, status, created_at")
      .single();

    if (error) throw new Error(error.message);

    const { error: auditErr } = await db.from("audit_log").insert({
      tenant_id: user.tenant_id,
      user_id: user.id,
      action: "request_correction",
      target: data.id,
    });
    if (auditErr) throw new Error(auditErr.message);

    return data;
  });
