"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  Save,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/types";
import type { Level, Role, RoleRow, User } from "@/lib/types";
import { AuthGuard } from "@/components/auth-guard";
import { NextRoleSelect } from "@/components/next-role-select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const RELEVANCE_OPTIONS: { value: RoleRow["relevance"]; label: string }[] = [
  { value: "critical", label: "Critical" },
  { value: "supporting", label: "Supporting" },
  { value: "not_applicable", label: "Not applicable" },
];

const LEVEL_OPTIONS: Level[] = ["L1", "L2", "L3", "L4"];
const CONSISTENCY_OPTIONS: (1 | 2 | 3 | 4)[] = [1, 2, 3, 4];

function RoleDetailContent({ user }: { user: User }) {
  const params = useParams<{ id: string }>();
  const roleId = params.id;

  const [role, setRole] = useState<Role | null>(null);
  const [rows, setRows] = useState<RoleRow[]>([]);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);

  const loadRole = useCallback(async () => {
    try {
      const data = await api.getRole(roleId);
      setRole(data);
      setRows(data.rows);
      setDirty(false);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to load role."
      );
    } finally {
      setLoading(false);
    }
  }, [roleId]);

  useEffect(() => {
    if (user.role !== "hr") {
      Promise.resolve().then(() => setLoading(false));
      return;
    }
    let active = true;
    api
      .getRole(roleId)
      .then((data) => {
        if (!active) return;
        setRole(data);
        setRows(data.rows);
        setDirty(false);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Unable to load role."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [roleId, user.role]);

  if (user.role !== "hr") {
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
          className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800"
        >
          Only HR users can edit or approve role requirements.
        </div>
      </div>
    );
  }

  function updateRow(index: number, patch: Partial<RoleRow>) {
    setRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row))
    );
    setDirty(true);
    setActionError(null);
    setActionSuccess(null);
  }

  async function handleSaveDraft() {
    if (!role) return;
    setSaving(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const updated = await api.saveRole(role.id, rows);
      setRole(updated);
      setRows(updated.rows);
      setDirty(false);
      setActionSuccess(
        `Saved draft (${updated.title} v${updated.version}, status: ${updated.status}).`
      );
    } catch (err) {
      setActionError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Could not save role draft."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleApprove() {
    if (!role) return;
    setApproving(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      if (dirty) {
        const saved = await api.saveRole(role.id, rows);
        setRole(saved);
        setRows(saved.rows);
        setDirty(false);
      }
      const approved = await api.approveRole(role.id);
      setRole(approved);
      setRows(approved.rows);
      setActionSuccess(
        `Approved ${approved.title} (v${approved.version}).`
      );
    } catch (err) {
      setActionError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Could not approve role."
      );
    } finally {
      setApproving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading role">
        <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error || !role) {
    return (
      <div className="space-y-4">
        <Link
          href="/roles"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Roles</span>
        </Link>
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-5 text-red-800 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-medium">Unable to load role</p>
              <p className="text-sm text-red-700">
                {error ?? "Role not found."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setLoading(true);
              void loadRole();
            }}
            className="gap-1.5 border-red-200 bg-white text-red-800 hover:bg-red-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      </div>
    );
  }

  const busy = saving || approving;
  const criticalCount = rows.filter((r) => r.relevance === "critical").length;
  const supportingCount = rows.filter(
    (r) => r.relevance === "supporting"
  ).length;
  const naCount = rows.filter((r) => r.relevance === "not_applicable").length;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/roles"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Roles</span>
            </Link>
            <span className="text-slate-300">/</span>
            <span className="font-mono text-xs text-slate-500">{role.id}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              {role.title}
            </h1>
            <Badge variant="outline">v{role.version}</Badge>
            <Badge
              variant={role.status === "approved" ? "secondary" : "outline"}
              className="capitalize"
            >
              {role.status}
            </Badge>
          </div>
          <p className="text-xs text-slate-500">
            {role.function} &middot; Target {role.level} &middot;{" "}
            {rows.length} rows ({criticalCount} critical, {supportingCount}{" "}
            supporting, {naCount} not applicable)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => void handleSaveDraft()}
            className="gap-1.5 border-slate-200 bg-white text-slate-800"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Saving..." : "Save draft"}</span>
          </Button>
          <Button
            type="button"
            disabled={busy}
            onClick={() => void handleApprove()}
            className="gap-1.5 bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{approving ? "Approving..." : "Approve"}</span>
          </Button>
        </div>
      </section>

      <NextRoleSelect key={role.id} role={role} />

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {actionSuccess && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <p className="text-sm font-medium text-slate-700">
            No competency rows defined for this role
          </p>
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="hidden grid-cols-12 gap-4 border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-medium text-slate-500 md:grid">
            <div className="col-span-6">Competency</div>
            <div className="col-span-2">Relevance</div>
            <div className="col-span-2">Expected level</div>
            <div className="col-span-2">Expected consistency</div>
          </div>

          <div className="divide-y divide-slate-200">
            {rows.map((row, idx) => (
              <div
                key={row.competency_id}
                data-competency-id={row.competency_id}
                className="grid grid-cols-1 gap-3 p-4 md:grid-cols-12 md:items-center md:gap-4 md:px-5 md:py-3.5"
              >
                <div className="md:col-span-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                      {row.competency_id}
                    </span>
                    <span className="text-sm font-medium text-slate-900">
                      {row.title}
                    </span>
                  </div>
                </div>

                <div className="space-y-1 md:col-span-2 md:space-y-0">
                  <label
                    htmlFor={`rel-${row.competency_id}`}
                    className="block text-xs font-medium text-slate-500 md:hidden"
                  >
                    Relevance
                  </label>
                  <select
                    id={`rel-${row.competency_id}`}
                    aria-label={`${row.competency_id} relevance`}
                    value={row.relevance}
                    disabled={busy}
                    onChange={(e) =>
                      updateRow(idx, {
                        relevance: e.target.value as RoleRow["relevance"],
                      })
                    }
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
                  >
                    {RELEVANCE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 md:col-span-2 md:space-y-0">
                  <label
                    htmlFor={`lvl-${row.competency_id}`}
                    className="block text-xs font-medium text-slate-500 md:hidden"
                  >
                    Expected level
                  </label>
                  <select
                    id={`lvl-${row.competency_id}`}
                    aria-label={`${row.competency_id} expected level`}
                    value={row.expected_level}
                    disabled={busy}
                    onChange={(e) =>
                      updateRow(idx, {
                        expected_level: e.target.value as Level,
                      })
                    }
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
                  >
                    {LEVEL_OPTIONS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 md:col-span-2 md:space-y-0">
                  <label
                    htmlFor={`con-${row.competency_id}`}
                    className="block text-xs font-medium text-slate-500 md:hidden"
                  >
                    Expected consistency
                  </label>
                  <select
                    id={`con-${row.competency_id}`}
                    aria-label={`${row.competency_id} expected consistency`}
                    value={row.expected_consistency}
                    disabled={busy}
                    onChange={(e) =>
                      updateRow(idx, {
                        expected_consistency: Number(
                          e.target.value
                        ) as RoleRow["expected_consistency"],
                      })
                    }
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
                  >
                    {CONSISTENCY_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function RoleDetailPage() {
  return <AuthGuard>{(user) => <RoleDetailContent user={user} />}</AuthGuard>;
}
