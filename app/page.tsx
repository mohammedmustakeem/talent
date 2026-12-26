"use client";

import { AuthGuard } from "@/components/auth-guard";
import { Badge } from "@/components/ui/badge";

export default function HomePage() {
  return (
    <AuthGuard>
      {(user) => (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                  Welcome back, {user.name}
                </h1>
                <p className="text-sm text-slate-500">
                  Signed in to {user.tenant_name} workspace.
                </p>
              </div>
              <Badge variant="secondary" className="w-fit capitalize">
                Role: {user.role}
              </Badge>
            </div>
          </section>

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Organization
              </p>
              <p className="mt-1.5 text-base font-semibold text-slate-900">
                {user.tenant_name}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Tenant ID: {user.tenant_id}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Account
              </p>
              <p className="mt-1.5 truncate text-base font-semibold text-slate-900">
                {user.email}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                User ID: {user.id}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:col-span-2 lg:col-span-1">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Employee Record
              </p>
              <p className="mt-1.5 text-base font-semibold text-slate-900">
                {user.employee_id ?? "No employee profile"}
              </p>
              <p className="mt-0.5 text-xs capitalize text-slate-500">
                Access scope: {user.role}
              </p>
            </div>
          </section>
        </div>
      )}
    </AuthGuard>
  );
}
