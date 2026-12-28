import { handle } from "@/lib/server/http";

export const GET = () =>
  handle(async ({ db, user }) => {
    const [empRes, convRes, corrRes] = await Promise.all([
      db
        .from("employees")
        .select("id, tenant_id, name, manager_id, role_id, location")
        .order("id"),
      db
        .from("conversations")
        .select(
          "id, tenant_id, employee_id, author_user_id, author_role, date, type, text, status"
        )
        .order("date", { ascending: false }),
      db
        .from("corrections")
        .select("id, employee_id, competency_id, text, status, created_at")
        .eq("status", "open")
        .order("created_at", { ascending: false }),
    ]);

    if (empRes.error) throw new Error(empRes.error.message);
    if (convRes.error) throw new Error(convRes.error.message);
    if (corrRes.error) throw new Error(corrRes.error.message);

    const people = empRes.data ?? [];
    const notes = convRes.data ?? [];
    const open_corrections = corrRes.data ?? [];
    const my_notes = notes.filter((n) => n.author_user_id === user.id);

    let notes_to_review: typeof notes = [];
    if (user.role === "manager" || user.role === "hr") {
      const submittedIds = notes
        .filter((n) => n.status === "submitted")
        .map((n) => n.id);

      if (submittedIds.length > 0) {
        const [evRes, jobRes] = await Promise.all([
          db
            .from("evidence")
            .select("conversation_id")
            .in("conversation_id", submittedIds)
            .eq("review_state", "proposed"),
          db
            .from("jobs")
            .select("conversation_id, status")
            .in("conversation_id", submittedIds)
            .eq("status", "done"),
        ]);

        if (evRes.error) throw new Error(evRes.error.message);
        if (jobRes.error) throw new Error(jobRes.error.message);

        const proposedConvIds = new Set(
          (evRes.data ?? []).map((e) => e.conversation_id)
        );
        const doneJobConvIds = new Set(
          (jobRes.data ?? []).map((j) => j.conversation_id)
        );

        // Include notes with proposed evidence or submitted notes lacking a completed job (unread/failed AI).
        notes_to_review = notes.filter(
          (n) =>
            n.status === "submitted" &&
            (proposedConvIds.has(n.id) || !doneJobConvIds.has(n.id))
        );
      }
    }

    let roles_to_approve: { id: string; title: string }[] = [];
    if (user.role === "hr") {
      const { data: provRoles, error: roleErr } = await db
        .from("roles")
        .select("id, title")
        .eq("tenant_id", user.tenant_id)
        .eq("status", "provisional")
        .order("id");
      if (roleErr) throw new Error(roleErr.message);
      roles_to_approve = provRoles ?? [];
    }

    return {
      people,
      notes_to_review,
      roles_to_approve,
      open_corrections,
      my_notes,
    };
  });
