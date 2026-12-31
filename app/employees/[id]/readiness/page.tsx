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
  Sparkles,
} from "lucide-react";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/types";
import type { Action, Interest, Profile, Role, User } from "@/lib/types";
import { AuthGuard } from "@/components/auth-guard";
import { StatusBadge } from "@/components/status-badge";
import {
  HrDecisionControls,
  NextActionCard,
  RequirementRow,
  VersionHistorySection,
} from "@/components/readiness-sections";
import { ConditionsBox } from "@/components/company-rules";
import { RecheckBox, SeparateFacts, ShareInterest } from "@/components/role-extras";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const INTEREST_OPTIONS: { value: Exclude<Interest, null>; label: string }[] = [
  { value: "interested", label: "Interested" },
  { value: "not_now", label: "Not now" },
  { value: "undecided", label: "Undecided" },
];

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

function ReadinessView({ user }: { user: User }) {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const employeeId = params.id;

  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [snapshots, setSnapshots] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [interestSaving, setInterestSaving] = useState(false);
  const [interestError, setInterestError] = useState<string | null>(null);

  const loadRoleData = useCallback(
    async (roleId: string, isInitial: boolean) => {
      if (isInitial) setLoading(true);
      else setSwitchingRole(true);
      setError(null);
      try {
        const [prof, snaps] = await Promise.all([
          api.getProfile(employeeId, roleId),
          api.getSnapshots(employeeId, roleId),
        ]);
        setProfile(prof);
        setSnapshots(snaps);
      } catch (err) {
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Unable to load readiness profile."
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
        return Promise.all([
          api.getProfile(employeeId, initialRoleId),
          api.getSnapshots(employeeId, initialRoleId),
        ]).then(([prof, snaps]) => {
          if (!active) return;
          setProfile(prof);
          setSnapshots(snaps);
          setError(null);
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Unable to load readiness profile."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // Run on employeeId mount/change; subsequent role switches call loadRoleData directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId]);

  function handleRoleChange(nextRoleId: string) {
    setSelectedRoleId(nextRoleId);
    router.replace(`/employees/${employeeId}/readiness?role=${nextRoleId}`);
    void loadRoleData(nextRoleId, false);
  }

  async function handleInterestChange(nextInterest: Interest, shared: boolean) {
    if (!selectedRoleId) return;
    setInterestSaving(true);
    setInterestError(null);
    try {
      const updated = await api.setInterest(
        employeeId,
        selectedRoleId,
        nextInterest,
        shared
      );
      setProfile(updated);
    } catch (err) {
      setInterestError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Could not save role interest."
      );
    } finally {
      setInterestSaving(false);
    }
  }

  async function handleSubmitCorrection(competencyId: string, text: string) {
    await api.submitCorrection(employeeId, competencyId, text);
  }

  async function handleSaveAction(updated: Action) {
    const saved = await api.updateAction(employeeId, selectedRoleId, updated);
    setProfile((prev) => (prev ? { ...prev, next_action: saved } : prev));
    const snaps = await api.getSnapshots(employeeId, selectedRoleId);
    setSnapshots(snaps);
  }

  async function handleDecide(
    decision: "approve" | "revise" | "reject" | "defer",
    reason: string
  ) {
    if (!profile) return;
    await api.decide({
      employee_id: employeeId,
      snapshot_id: profile.snapshot_id,
      expected_version: profile.version,
      decision,
      reason,
    });
    await loadRoleData(selectedRoleId, false);
  }

  if (loading) {
    return (
      <div
        className="space-y-4"
        aria-busy="true"
        aria-label="Loading readiness"
      >
        <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-52 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </Link>
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-5 text-red-800 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-medium">Unable to load readiness profile</p>
              <p className="text-sm text-red-700">{error}</p>
            </div>
          </div>
          {selectedRoleId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => loadRoleData(selectedRoleId, true)}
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
          No roles available to assess readiness
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Ask HR to configure target roles for this organization.
        </p>
      </div>
    );
  }

  const isOwnProfile =
    user.role === "employee" && user.employee_id === employeeId;

  return (
    <div className="space-y-6">
      {/* 1. Role selector */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                {profile.employee.name}
              </h1>
              {profile.version > 0 && (
                <Badge variant="outline">v{profile.version}</Badge>
              )}
              <Badge variant="secondary" className="capitalize">
                {profile.result_state}
              </Badge>
            </div>
            <p className="text-sm text-slate-500">
              Current role: {profile.current_role.title} (
              {profile.current_role.level})
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex flex-col gap-1.5 sm:min-w-[280px]">
              <Label
                htmlFor="target-role-select"
                className="text-xs font-medium uppercase tracking-wide text-slate-500"
              >
                Target role
              </Label>
              <select
                id="target-role-select"
                aria-label="Target role"
                value={selectedRoleId}
                disabled={switchingRole}
                onChange={(e) => handleRoleChange(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.level})
                    {r.status === "provisional" ? " — Provisional" : ""}
                  </option>
                ))}
              </select>
            </div>
            <Link
              href={`/employees/${employeeId}/export?role=${selectedRoleId}`}
              className="inline-flex h-10 shrink-0 items-center whitespace-nowrap justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" />
              <span>Export PDF</span>
            </Link>
            <Link
              href={`/employees/${employeeId}/report?role=${selectedRoleId}`}
              className="inline-flex h-10 shrink-0 items-center whitespace-nowrap justify-center rounded-lg border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Open report
            </Link>
          </div>
        </div>

        {isOwnProfile && (
          <div className="mt-4 flex flex-col gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-slate-800">
                Your interest in {profile.target_role.title}
              </p>
              {interestError && (
                <p className="text-xs text-red-700">{interestError}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {INTEREST_OPTIONS.map((opt) => {
                const selected = profile.employee_interest === opt.value;
                return (
                  <Button
                    key={opt.value}
                    type="button"
                    size="sm"
                    variant={selected ? "default" : "outline"}
                    disabled={interestSaving}
                    onClick={() =>
                      handleInterestChange(
                        opt.value,
                        profile.interest_shared ?? false
                      )
                    }
                    className={
                      selected
                        ? "bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
                        : "border-slate-200 bg-white text-slate-700"
                    }
                  >
                    {opt.label}
                  </Button>
                );
              })}
            </div>
            <ShareInterest profile={profile} busy={interestSaving} onShare={handleInterestChange} />
          </div>
        )}
      </section>

      {/* 2. Status badge, critical count, prerequisites, main reason, next action */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        {profile.readiness === null ? (
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <Badge variant="secondary">Provisional role</Badge>
            <p className="text-base font-semibold text-slate-900">
              Provisional role, no answer yet
            </p>
            <p className="text-sm text-slate-600">
              {profile.target_role.title} is still provisional and has not been
              approved by HR yet.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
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

            <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Main reason
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-800">
                {profile.readiness.main_reason}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Next action summary
              </p>
              <p className="mt-1 text-sm text-slate-700">
                {profile.next_action
                  ? profile.next_action.text
                  : profile.suggested_action
                    ? `A first step to try: ${profile.suggested_action}`
                    : "No next action set yet."}
              </p>
            </div>
          </div>
        )}
      </section>

      {user.role === "hr" && (
        <ConditionsBox
          key={selectedRoleId}
          employeeId={employeeId}
          roleId={selectedRoleId}
          onSaved={() => void loadRoleData(selectedRoleId, false)}
        />
      )}

      <SeparateFacts profile={profile} user={user} />

      {/* 3. What the person already does at this level */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">
          What {profile.employee.name} already does at this level
        </h2>
        {!profile.readiness ||
        profile.readiness.already_demonstrated.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            No behaviours demonstrated at this level yet.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {profile.readiness.already_demonstrated.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-sm text-slate-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 4. One row per requirement */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">
            Requirements
          </h2>
          <span className="text-xs font-medium text-slate-500">
            Click a requirement to inspect evidence
          </span>
        </div>

        {profile.requirements.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-xs">
            No critical requirements to evaluate for this role yet.
          </div>
        ) : (
          <div className="space-y-3">
            {profile.requirements.map((req) => (
              <RequirementRow
                key={req.competency_id}
                requirement={req}
                evidenceList={profile.evidence}
                canRequestCorrection={isOwnProfile}
                onSubmitCorrection={handleSubmitCorrection}
              />
            ))}
          </div>
        )}
      </section>

      {/* 5. Pattern box, if there is one */}
      {profile.patterns.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#0B4FCD]" />
            <h2 className="text-base font-semibold text-slate-900">Patterns</h2>
          </div>
          <div className="mt-3 space-y-3">
            {profile.patterns.map((pattern) => (
              <div
                key={pattern.pattern_id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-700">
                    {pattern.pattern_id}
                  </span>
                  <Badge variant="outline" className="capitalize">
                    {pattern.state.replaceAll("_", " ")}
                  </Badge>
                </div>
                <p className="mt-2 text-sm text-slate-700">
                  {pattern.explanation}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 6. Next action with Edit button */}
      <NextActionCard
        suggestion={profile.suggested_action}
        action={profile.next_action}
        onSaveAction={handleSaveAction}
      />

      {/* 7. What would change this answer */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">
          What would change this answer
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          {profile.readiness
            ? profile.readiness.what_would_change_this
            : "Approve the provisional role first to compute readiness criteria."}
        </p>
      </section>

      {/* 8. Version history (v1 and v2 side by side) */}
      <VersionHistorySection snapshots={snapshots} />

      {user.role === "hr" && profile.version > 0 && (
        <RecheckBox key={`${selectedRoleId}-recheck`} profile={profile} onDone={() => void loadRoleData(selectedRoleId, false)} />
      )}

      {/* Extra HR controls */}
      <HrDecisionControls
        profile={profile}
        role={user.role}
        onDecide={handleDecide}
      />
    </div>
  );
}

export default function EmployeeReadinessPage() {
  return (
    <AuthGuard>
      {(user) => (
        <Suspense
          fallback={
            <div className="space-y-4">
              <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
              <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white" />
            </div>
          }
        >
          <ReadinessView user={user} />
        </Suspense>
      )}
    </AuthGuard>
  );
}
