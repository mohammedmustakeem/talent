"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Printer,
  RefreshCw,
} from "lucide-react";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/types";
import type { Profile, Role, User } from "@/lib/types";
import { AuthGuard } from "@/components/auth-guard";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

function pickDefaultRoleId(
  roles: Role[],
  queryRole: string | null,
  currentRoleId: string | undefined
): string {
  if (queryRole && roles.some((r) => r.id === queryRole)) return queryRole;
  const next = roles.find((r) => r.id === currentRoleId)?.next_role_id;
  if (next && roles.some((r) => r.id === next)) return next;
  const firstApproved = roles.find((r) => r.status === "approved");
  return firstApproved?.id ?? roles[0]?.id ?? "";
}

function ExportView({ user }: { user: User }) {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const employeeId = params.id;

  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRoleProfile = useCallback(
    async (roleId: string, isInitial: boolean) => {
      if (isInitial) setLoading(true);
      else setSwitchingRole(true);
      setError(null);
      try {
        const prof = await api.getProfile(employeeId, roleId);
        setProfile(prof);
      } catch (err) {
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Unable to load readiness export."
        );
      } finally {
        setLoading(false);
        setSwitchingRole(false);
      }
    },
    [employeeId]
  );

  useEffect(() => {
    let active = true;
    const initialQueryRole = searchParams.get("role");
    Promise.all([api.listRoles(), api.listEmployees()])
      .then(([list, people]) => {
        if (!active) return;
        setRoles(list);
        const initialRoleId = pickDefaultRoleId(
          list,
          initialQueryRole,
          people.find((x) => x.id === employeeId)?.role_id
        );
        setSelectedRoleId(initialRoleId);
        if (!initialRoleId) {
          setLoading(false);
          return;
        }
        return api.getProfile(employeeId, initialRoleId).then((prof) => {
          if (!active) return;
          setProfile(prof);
          setError(null);
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Unable to load readiness export."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // Initial load per employeeId; subsequent role changes call loadRoleProfile directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId]);

  function handleRoleChange(nextRoleId: string) {
    setSelectedRoleId(nextRoleId);
    router.replace(`/employees/${employeeId}/export?role=${nextRoleId}`);
    void loadRoleProfile(nextRoleId, false);
  }

  if (loading) {
    return (
      <div
        className="space-y-4"
        aria-busy="true"
        aria-label="Loading export preview"
      >
        <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Link
          href={`/employees/${employeeId}/readiness`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to readiness</span>
        </Link>
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-5 text-red-800 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-medium">Unable to load export</p>
              <p className="text-sm text-red-700">{error}</p>
            </div>
          </div>
          {selectedRoleId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadRoleProfile(selectedRoleId, true)}
              className="gap-1.5 border-red-200 bg-white text-red-800 hover:bg-red-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </Button>
          )}
        </div>
      </div>
    );
  }

  if (roles.length === 0 || !profile) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <p className="text-sm font-medium text-slate-800">
          No readiness data available to export
        </p>
      </div>
    );
  }

  // Note: Private panel_notes are intentionally never included in the export document.
  return (
    <div className="space-y-6">
      {/* Screen-only toolbar; hidden in print/PDF output */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/employees/${employeeId}/readiness?role=${selectedRoleId}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to readiness</span>
          </Link>
          <span className="text-slate-300">|</span>
          <div className="flex items-center gap-2">
            <Label
              htmlFor="export-role-select"
              className="text-xs font-medium uppercase tracking-wide text-slate-500"
            >
              Role
            </Label>
            <select
              id="export-role-select"
              value={selectedRoleId}
              disabled={switchingRole}
              onChange={(e) => handleRoleChange(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} ({r.level})
                  {r.status === "provisional" ? " — Provisional" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Button
          type="button"
          onClick={() => window.print()}
          className="w-fit gap-2 bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
        >
          <Printer className="h-4 w-4" />
          <span>Print / Save as PDF</span>
        </Button>
      </div>

      {/* Clean printable readiness sheet */}
      <article className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {user.tenant_name} &middot; Role Readiness Report
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {profile.employee.name}
            </h1>
            <p className="text-sm text-slate-600">
              Current role: {profile.current_role.title} (
              {profile.current_role.level}) &rarr; Target role:{" "}
              <strong>
                {profile.target_role.title} ({profile.target_role.level})
              </strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {profile.version > 0 && (
              <Badge variant="outline">v{profile.version}</Badge>
            )}
            <Badge variant="secondary" className="capitalize">
              {profile.result_state}
            </Badge>
            <span>{profile.created_at.slice(0, 10)}</span>
          </div>
        </header>

        <section className="space-y-3">
          {profile.readiness === null ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-base font-semibold text-slate-900">
                Provisional role, no answer yet
              </p>
              <p className="mt-1 text-sm text-slate-600">
                {profile.target_role.title} has not been approved yet.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <StatusBadge status={profile.readiness.status} />
                <p className="text-sm font-semibold text-slate-900">
                  {profile.readiness.critical_met} of{" "}
                  {profile.readiness.critical_total} critical requirements met
                </p>
              </div>
              <p className="text-sm font-medium text-slate-700">
                Prerequisites: {profile.readiness.prerequisites_met} of{" "}
                {profile.readiness.prerequisites_total} met
              </p>
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Main reason
                </p>
                <p className="mt-1 text-sm text-slate-800">
                  {profile.readiness.main_reason}
                </p>
              </div>
            </div>
          )}
        </section>

        {profile.readiness &&
          profile.readiness.already_demonstrated.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900">
                What {profile.employee.name} already does at this level
              </h2>
              <ul className="space-y-1.5">
                {profile.readiness.already_demonstrated.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-sm text-slate-700"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Requirements
          </h2>
          {profile.requirements.length === 0 ? (
            <p className="text-sm text-slate-500">
              No requirements evaluated for this role yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
              {profile.requirements.map((req) => (
                <div key={req.competency_id} className="space-y-1.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                        {req.competency_id}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {req.title}
                      </span>
                    </div>
                    <StatusBadge status={req.status} />
                  </div>
                  <p className="text-sm text-slate-700">
                    <strong>What happened:</strong>{" "}
                    {req.actual ?? "No recorded example yet."}
                  </p>
                  <p className="text-sm text-slate-700">
                    <strong>What is missing:</strong>{" "}
                    {req.remaining_difference ?? "Nothing missing."}
                  </p>
                  {[...new Set(profile.evidence.filter((e) => [...req.supporting_evidence_ids, ...req.contrary_evidence_ids].includes(e.id) && e.behaviour_text).map((e) => `${e.direction === "supporting" ? "Shows" : "Goes against"}: ${e.behaviour_text}`))].map((text) => (
                    <p key={text} className="text-sm text-slate-700">
                      <strong>Behaviour in the standard.</strong> {text}
                    </p>
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>

        {profile.patterns.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-slate-900">Patterns</h2>
            <div className="space-y-2">
              {profile.patterns.map((pat) => (
                <div
                  key={pat.pattern_id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700"
                >
                  <span className="font-mono text-xs font-semibold text-slate-900">
                    {pat.pattern_id}:{" "}
                  </span>
                  {pat.explanation}
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-2">
          <h2 className="text-base font-semibold text-slate-900">
            Next action
          </h2>
          {!profile.next_action ? (
            <p className="text-sm text-slate-500">No next action set yet.</p>
          ) : (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-sm">
              <p className="font-medium text-slate-900">
                {profile.next_action.text}
              </p>
              <p className="text-xs text-slate-600">
                Owner: {profile.next_action.owner} &middot; Sponsor:{" "}
                {profile.next_action.sponsor} &middot; Review date:{" "}
                {profile.next_action.review_date}
              </p>
              <p className="text-xs text-slate-600">
                Proof: {profile.next_action.proof}
              </p>
            </div>
          )}
        </section>

        {profile.readiness && (
          <section className="space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900">
              What would change this answer
            </h2>
            <p className="text-sm text-slate-700">
              {profile.readiness.what_would_change_this}
            </p>
          </section>
        )}
      </article>
    </div>
  );
}

export default function EmployeeExportPage() {
  return (
    <AuthGuard>
      {(user) => (
        <Suspense
          fallback={
            <div className="space-y-4">
              <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
              <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
            </div>
          }
        >
          <ExportView user={user} />
        </Suspense>
      )}
    </AuthGuard>
  );
}
