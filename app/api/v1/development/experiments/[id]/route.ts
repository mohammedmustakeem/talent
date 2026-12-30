import { body, handle } from "@/lib/server/http";
import { ApiError } from "@/lib/types";
import type { Action } from "@/lib/types";

type P = { params: Promise<{ id: string }> };

function isUuid(x: string): boolean {
  return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
}

export const PUT = (req: Request, { params }: P) =>
  handle(async ({ db, user }) => {
    const actionId = (await params).id;
    if (!isUuid(actionId)) throw new ApiError(404, "Action not found");

    const input = await body<Partial<Action>>(req);
    const text = String(input.text ?? "").trim();
    const owner = String(input.owner ?? "").trim();
    const sponsor = String(input.sponsor ?? "").trim();
    const reviewDate = String(input.review_date ?? "").trim();
    const proof = String(input.proof ?? "").trim();
    const expectedVersion = input.version;

    if (!text) throw new ApiError(400, "Action text is required");
    if (!owner) throw new ApiError(400, "Owner is required");
    if (!sponsor) throw new ApiError(400, "Sponsor is required");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(reviewDate)) {
      throw new ApiError(400, "Review date is required");
    }
    if (!proof) throw new ApiError(400, "Proof is required");

    const { data: existing, error: findErr } = await db
      .from("actions")
      .select("id, version")
      .eq("id", actionId)
      .maybeSingle();

    if (findErr) throw new Error(findErr.message);
    if (!existing) throw new ApiError(404, "Action not found");

    if (
      typeof expectedVersion !== "number" ||
      existing.version !== expectedVersion
    ) {
      throw new ApiError(409, "Someone changed this. Reload and try again.");
    }

    const { data: updated, error: upErr } = await db
      .from("actions")
      .update({
        version: existing.version + 1,
        text,
        owner,
        sponsor,
        review_date: reviewDate,
        proof,
      })
      .eq("id", existing.id)
      .eq("version", expectedVersion)
      .select("id, version, text, owner, sponsor, review_date, proof")
      .maybeSingle();

    if (upErr) throw new Error(upErr.message);
    if (!updated) {
      throw new ApiError(409, "Someone changed this. Reload and try again.");
    }

    const { error: auditErr } = await db.from("audit_log").insert({
      tenant_id: user.tenant_id,
      user_id: user.id,
      action: "edit_action",
      target: updated.id,
    });
    if (auditErr) throw new Error(auditErr.message);

    return updated;
  });
