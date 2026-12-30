import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppUser } from "@/lib/ai/service";
import type { Action, Interest, Profile, ResultState } from "@/lib/types";

const DECISION_TO_STATE: Record<string, ResultState> = {
  approve: "approved",
  revise: "provisional",
  reject: "rejected",
  defer: "deferred",
};

export interface SnapshotRow {
  id: string;
  tenant_id: string;
  employee_id: string;
  target_role_id: string;
  version: number;
  created_at: string;
  result: Profile;
}

/** Assembles a Profile from a stored snapshot row using the caller's RLS-scoped Supabase client. */
export async function presentSnapshot(
  db: SupabaseClient,
  user: AppUser,
  snap: SnapshotRow
): Promise<Profile> {
  const [decRes, intRes, actRes, noteRes] = await Promise.all([
    db
      .from("decisions")
      .select("decision")
      .eq("snapshot_id", snap.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("interests")
      .select("interest, shared")
      .eq("tenant_id", snap.tenant_id)
      .eq("employee_id", snap.employee_id)
      .eq("target_role_id", snap.target_role_id)
      .maybeSingle(),
    db
      .from("actions")
      .select("id, version, text, owner, sponsor, review_date, proof")
      .eq("tenant_id", snap.tenant_id)
      .eq("employee_id", snap.employee_id)
      .eq("target_role_id", snap.target_role_id)
      .maybeSingle(),
    user.role === "hr"
      ? db
          .from("panel_notes")
          .select("text")
          .eq("tenant_id", snap.tenant_id)
          .eq("employee_id", snap.employee_id)
          .eq("target_role_id", snap.target_role_id)
          .order("created_at")
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (decRes.error) throw new Error(decRes.error.message);
  if (intRes.error) throw new Error(intRes.error.message);
  if (actRes.error) throw new Error(actRes.error.message);
  if (noteRes.error) throw new Error(noteRes.error.message);

  const { panel_notes: _ignored, ...base } = snap.result;
  void _ignored;

  const latestDecision = decRes.data?.decision as string | undefined;
  const result_state: ResultState =
    (latestDecision && DECISION_TO_STATE[latestDecision]) || "provisional";
  const employee_interest = (intRes.data?.interest ?? null) as Interest;
  const interest_shared = Boolean(intRes.data?.shared ?? false);
  const next_action = (actRes.data as Action | null) ?? base.next_action;

  const profile: Profile = {
    ...base,
    snapshot_id: snap.id,
    version: snap.version,
    created_at: snap.created_at,
    result_state,
    patterns: user.role === "employee" ? [] : base.patterns,
    employee_interest,
    interest_shared,
    next_action,
  };

  if (user.role === "hr") {
    const notesText = (noteRes.data ?? [])
      .map((n: { text: string }) => n.text)
      .join("\n");
    profile.panel_notes = notesText || null;
  }

  return profile;
}
