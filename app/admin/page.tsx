"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BookOpen,
  ListChecks,
  History,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/types";
import type { AiUsage, AuditEvent, KnowledgeRelease, User } from "@/lib/types";
import { AuthGuard } from "@/components/auth-guard";
import { MvpCoverage } from "@/components/mvp-coverage";
import { KnowledgeUpload } from "@/components/knowledge-upload";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

type AdminTab = "knowledge" | "coverage" | "ai_usage" | "audit";

function formatLocalDateTime(iso: string, withSeconds = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  if (!withSeconds) return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
}

const TABS: {
  id: AdminTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "knowledge", label: "Knowledge", icon: BookOpen },
  { id: "coverage", label: "What is included", icon: ListChecks },
  { id: "ai_usage", label: "AI usage", icon: Activity },
  { id: "audit", label: "Audit log", icon: History },
];

function AdminContent({ user }: { user: User }) {
  const [activeTab, setActiveTab] = useState<AdminTab>("knowledge");
  const [releases, setReleases] = useState<KnowledgeRelease[]>([]);
  const [aiUsage, setAiUsage] = useState<AiUsage[]>([]);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [relData, usageData, auditData] = await Promise.all([
      api.listReleases(),
      api.listAiUsage(),
      api.listAudit(),
    ]);
    setReleases(relData);
    setAiUsage(usageData);
    setAudit(auditData);
    setError(null);
  }, []);

  useEffect(() => {
    if (user.role !== "admin") {
      Promise.resolve().then(() => setLoading(false));
      return;
    }
    let active = true;
    Promise.all([api.listReleases(), api.listAiUsage(), api.listAudit()])
      .then(([relData, usageData, auditData]) => {
        if (!active) return;
        setReleases(relData);
        setAiUsage(usageData);
        setAudit(auditData);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Unable to load admin data."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user.role]);

  async function refreshAll() {
    setLoading(true);
    setError(null);
    try {
      await loadAll();
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to load admin data."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleActivate(releaseId: string) {
    setActionBusy(releaseId);
    setActionError(null);
    try {
      const updated = await api.activateRelease(releaseId);
      setReleases(updated);
      const updatedAudit = await api.listAudit();
      setAudit(updatedAudit);
    } catch (err) {
      setActionError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to activate release."
      );
    } finally {
      setActionBusy(null);
    }
  }

  async function handleRollback() {
    setActionBusy("rollback");
    setActionError(null);
    try {
      const updated = await api.rollbackRelease();
      setReleases(updated);
      const updatedAudit = await api.listAudit();
      setAudit(updatedAudit);
    } catch (err) {
      setActionError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to roll back release."
      );
    } finally {
      setActionBusy(null);
    }
  }

  if (user.role !== "admin") {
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
          Only Admin users can access the Admin console.
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading admin">
        <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-5 text-red-800 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium">Unable to load admin console</p>
            <p className="text-sm text-red-700">{error}</p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void refreshAll()}
          className="gap-1.5 border-red-200 bg-white text-red-800 hover:bg-red-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#0B4FCD]" />
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              Admin
            </h1>
          </div>
          <p className="text-sm text-slate-500">
            Manage knowledge releases, AI usage telemetry, and audit logs.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void refreshAll()}
          className="w-fit gap-1.5 border-slate-200 bg-white text-slate-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </Button>
      </section>

      <div
        role="tablist"
        aria-label="Admin sections"
        className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                setActionError(null);
              }}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-[#0B4FCD] text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {activeTab === "knowledge" && (
        <KnowledgeUpload onSaved={setReleases} />
      )}

      {activeTab === "knowledge" && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Knowledge releases
              </h2>
              <p className="text-xs text-slate-500">
                Activate a staged release or roll back to the previous release.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionBusy !== null}
              onClick={() => void handleRollback()}
              className="gap-1.5 border-slate-200 bg-white text-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>
                {actionBusy === "rollback" ? "Rolling back..." : "Roll back"}
              </span>
            </Button>
          </div>

          {releases.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No knowledge releases available yet.
            </p>
          ) : (
            <div className="space-y-3">
              {releases.map((rel) => (
                <div
                  key={rel.id}
                  data-release-id={rel.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-slate-900">
                        {rel.id}
                      </span>
                      <Badge
                        variant={
                          rel.status === "active" ? "default" : "secondary"
                        }
                        className={
                          rel.status === "active"
                            ? "bg-emerald-600 text-white capitalize"
                            : "capitalize"
                        }
                      >
                        {rel.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-600">
                      Imported: <strong>{rel.imported}</strong> &middot;
                      Rejected: <strong>{rel.rejected}</strong> &middot; Loaded:{" "}
                      {formatLocalDateTime(rel.loaded_at)}
                    </p>
                    {rel.errors.length > 0 && (
                      <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        {rel.errors.map((e, i) => (
                          <li key={i}>{e}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {rel.status !== "active" && (
                    <Button
                      type="button"
                      size="sm"
                      disabled={actionBusy !== null}
                      onClick={() => void handleActivate(rel.id)}
                      className="w-fit bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
                    >
                      {actionBusy === rel.id ? "Activating..." : "Activate"}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "coverage" && <MvpCoverage />}

      {activeTab === "ai_usage" && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              AI usage
            </h2>
            <span className="text-xs font-medium text-slate-500">
              {aiUsage.length} {aiUsage.length === 1 ? "record" : "records"},
              total ${aiUsage.reduce((sum, r) => sum + r.cost_usd, 0).toFixed(4)}
            </span>
          </div>

          {aiUsage.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              No AI usage records yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Time</th>
                    <th className="px-4 py-3">Task</th>
                    <th className="px-4 py-3">Model</th>
                    <th className="px-4 py-3">Tokens (in / out)</th>
                    <th className="px-4 py-3">Cost (USD)</th>
                    <th className="px-4 py-3">Latency</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {aiUsage.map((row) => (
                    <tr key={row.id}>
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-600">
                        {formatLocalDateTime(row.at)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {row.task}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {row.model}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-700">
                        {row.input_tokens} / {row.output_tokens}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-700">
                        ${row.cost_usd.toFixed(3)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-700">
                        {row.latency_ms} ms
                      </td>
                      <td className="px-5 py-3">
                        <Badge
                          variant="outline"
                          className={
                            row.ok
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-amber-200 bg-amber-50 text-amber-800"
                          }
                        >
                          {row.ok ? "OK" : "Failed"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === "audit" && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Audit log
            </h2>
            <span className="text-xs font-medium text-slate-500">
              {audit.length} {audit.length === 1 ? "event" : "events"}
            </span>
          </div>

          {audit.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              No audit events recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Time</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-5 py-3">Target</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {audit.map((ev) => (
                    <tr key={ev.id}>
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-600">
                        {formatLocalDateTime(ev.at, true)}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {ev.actor}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        {ev.action}
                      </td>
                      <td className="px-5 py-3 text-slate-700">{ev.target}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default function AdminPage() {
  return <AuthGuard>{(user) => <AdminContent user={user} />}</AuthGuard>;
}
