"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  RefreshCw,
} from "lucide-react";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/types";
import type { Role, User } from "@/lib/types";
import { AuthGuard } from "@/components/auth-guard";
import { NewRoleForm } from "@/components/new-role-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

function RolesListContent({ user }: { user: User }) {
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRoles = useCallback(async () => {
    try {
      const data = await api.listRoles();
      setRoles(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to load roles."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user.role !== "hr") {
      Promise.resolve().then(() => setLoading(false));
      return;
    }
    let active = true;
    api
      .listRoles()
      .then((data) => {
        if (!active) return;
        setRoles(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Unable to load roles."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user.role]);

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
          Only HR users can manage role requirements.
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading roles">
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
            <p className="font-medium">Unable to load roles</p>
            <p className="text-sm text-red-700">{error}</p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setLoading(true);
            void fetchRoles();
          }}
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
            <Briefcase className="h-5 w-5 text-[#0B4FCD]" />
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              Roles &amp; Requirements
            </h1>
          </div>
          <p className="text-sm text-slate-500">
            Configure the 48 CORE competency expectations and approve roles for{" "}
            {user.tenant_name}.
          </p>
        </div>
        <Badge variant="secondary">{roles.length} roles</Badge>
      </section>

      <NewRoleForm />

      {roles.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <p className="text-sm font-medium text-slate-700">
            No roles found for this company
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {roles.map((r) => {
            const criticalCount = r.rows.filter(
              (row) => row.relevance === "critical"
            ).length;

            return (
              <article
                key={r.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-slate-900">
                      {r.title}
                    </h2>
                    <Badge
                      variant={
                        r.status === "approved" ? "secondary" : "outline"
                      }
                      className="capitalize"
                    >
                      {r.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    {r.function} &middot; Level {r.level} &middot; v{r.version}{" "}
                    &middot; {criticalCount} critical of {r.rows.length} rows
                  </p>
                </div>

                <div className="flex items-center justify-end border-t border-slate-100 pt-3">
                  <Link
                    href={`/roles/${r.id}`}
                    className="inline-flex items-center rounded-lg bg-[#0B4FCD] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0941AA]"
                  >
                    Edit requirements
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function RolesPage() {
  return <AuthGuard>{(user) => <RolesListContent user={user} />}</AuthGuard>;
}
