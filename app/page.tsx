"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Check,
  FileText,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/types";
import type { Correction, Employee, Home, Role, User } from "@/lib/types";
import { AuthGuard } from "@/components/auth-guard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

function HomeContent({ user }: { user: User }) {
  const [home, setHome] = useState<Home | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [decidedBy, setDecidedBy] = useState("");

  const fetchHome = useCallback(async () => {
    try {
      const [data, roleList] = await Promise.all([
        api.getHome(),
        user.role === "hr"
          ? api.listRoles().catch(() => [] as Role[])
          : Promise.resolve([] as Role[]),
      ]);
      setHome(data);
      setRoles(roleList);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError || err instanceof Error) {
        setError(err.message);
      } else {
        setError("Failed to load home data.");
      }
    } finally {
      setLoading(false);
    }
  }, [user.role]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getHome(),
      user.role === "hr"
        ? api.listRoles().catch(() => [] as Role[])
        : Promise.resolve([] as Role[]),
    ])
      .then(([data, roleList]) => {
        if (!active) return;
        setHome(data);
        setRoles(roleList);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError || err instanceof Error) {
          setError(err.message);
        } else {
          setError("Failed to load home data.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user.role]);

  function retryLoad() {
    setLoading(true);
    setError(null);
    void fetchHome();
  }

  async function handleResolveCorrection(
    correctionId: string,
    accept: boolean,
    effect?: "no_authority" | "wrong_evidence",
    whoCouldDecide?: string
  ) {
    setResolvingId(correctionId);
    setActionError(null);
    try {
      await api.resolveCorrection(
        correctionId,
        accept,
        effect,
        whoCouldDecide?.trim() || undefined
      );
      const updated = await api.getHome();
      setHome(updated);
      setAcceptingId(null);
      setDecidedBy("");
    } catch (err) {
      if (err instanceof ApiError || err instanceof Error) {
        setActionError(err.message);
      } else {
        setActionError("Could not update correction request.");
      }
    } finally {
      setResolvingId(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading home">
        <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white p-6" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white p-6" />
          <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white p-6" />
        </div>
      </div>
    );
  }

  if (error || !home) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-5 text-red-800 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium">Unable to load your workspace</p>
            <p className="text-sm text-red-700">
              {error ?? "Unexpected error loading home data."}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={retryLoad}
          className="gap-1.5 border-red-200 bg-white text-red-800 hover:bg-red-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </Button>
      </div>
    );
  }

  if (user.role === "admin") {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Admin Workspace
            </h1>
            <p className="text-sm text-slate-500">
              Manage knowledge releases, AI usage, and audit records.
            </p>
          </div>
          <Link
            href="/admin"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0B4FCD] px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0941AA]"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Go to Admin</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    );
  }

  const employeeMap = new Map<string, Employee>(
    home.people.map((p) => [p.id, p])
  );
  const roleMap = new Map<string, string>(roles.map((r) => [r.id, r.title]));

  if (user.role === "employee") {
    const readinessHref = user.employee_id
      ? `/employees/${user.employee_id}/readiness`
      : "/readiness";

    return (
      <div className="space-y-6">
        <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              Welcome back, {user.name}
            </h1>
            <p className="text-sm text-slate-500">
              View your conversation notes and track your role readiness.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/notes/new"
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              New note
            </Link>
            <Link
              href={readinessHref}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B4FCD] px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0941AA]"
            >
              <span>My readiness</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#0B4FCD]" />
              <h2 className="text-base font-semibold text-slate-900">
                My notes
              </h2>
            </div>
            <span className="text-xs font-medium text-slate-500">
              {home.my_notes.length}{" "}
              {home.my_notes.length === 1 ? "note" : "notes"}
            </span>
          </div>

          {home.my_notes.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                No notes yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Create a note to capture work examples for your readiness
                profile.
              </p>
              <Link
                href="/notes/new"
                className="mt-4 inline-flex items-center rounded-lg bg-[#0B4FCD] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0941AA]"
              >
                Write your first note
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200">
              {home.my_notes.map((note) => (
                <li
                  key={note.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-slate-900">
                        {note.date}
                      </span>
                      <Badge variant="secondary" className="capitalize">
                        {note.type.replaceAll("_", " ")}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="capitalize text-slate-600"
                      >
                        {note.status}
                      </Badge>
                    </div>
                    <p className="line-clamp-2 text-sm text-slate-600">
                      {note.text}
                    </p>
                  </div>
                  <Link
                    href={
                      note.status === "draft"
                        ? `/notes/new?id=${note.id}`
                        : `/notes/${note.id}/review`
                    }
                    className="shrink-0 text-sm font-medium text-[#0B4FCD] hover:underline"
                  >
                    Open
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    );
  }

  if (user.role === "manager") {
    return (
      <div className="space-y-6">
        <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              Welcome back, {user.name}
            </h1>
            <p className="text-sm text-slate-500">
              Your team in {user.tenant_name} and notes waiting for review.
            </p>
          </div>
          <Link
            href="/notes/new"
            className="inline-flex w-fit items-center justify-center rounded-lg bg-[#0B4FCD] px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0941AA]"
          >
            New note
          </Link>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#0B4FCD]" />
                <h2 className="text-base font-semibold text-slate-900">
                  Self and direct reports
                </h2>
              </div>
              <span className="text-xs font-medium text-slate-500">
                {home.people.length}{" "}
                {home.people.length === 1 ? "person" : "people"}
              </span>
            </div>

            {home.people.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No people assigned
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Direct reports will appear here once added to your team.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {home.people.map((person) => {
                  const isSelf = person.id === user.employee_id;
                  return (
                    <li
                      key={person.id}
                      className="flex items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {person.name}
                          </p>
                          {isSelf && (
                            <Badge variant="secondary">You</Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {person.location} &middot; {person.id}
                        </p>
                      </div>
                      <Link
                        href={`/employees/${person.id}/readiness`}
                        className="shrink-0 text-sm font-medium text-[#0B4FCD] hover:underline"
                      >
                        Inspect
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#0B4FCD]" />
                <h2 className="text-base font-semibold text-slate-900">
                  Notes waiting for review
                </h2>
              </div>
              <span className="text-xs font-medium text-slate-500">
                {home.notes_to_review.length}
              </span>
            </div>

            {home.notes_to_review.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No notes waiting for review
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Submitted team notes with proposed evidence will show up here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {home.notes_to_review.map((note) => (
                  <li
                    key={note.id}
                    className="flex items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {employeeMap.get(note.employee_id)?.name ??
                          note.employee_id}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {note.date} &middot; {note.text}
                      </p>
                    </div>
                    <Link
                      href={`/notes/${note.id}/review`}
                      className="shrink-0 text-sm font-medium text-[#0B4FCD] hover:underline"
                    >
                      Review
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    );
  }

  // HR view
  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Welcome back, {user.name}
          </h1>
          <p className="text-sm text-slate-500">
            Company overview for {user.tenant_name}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/import"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Import employees
          </Link>
          <Link
            href="/roles"
            className="inline-flex items-center rounded-lg bg-[#0B4FCD] px-3.5 py-2 text-sm font-medium text-white shadow-xs hover:bg-[#0941AA]"
          >
            Manage roles
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Company employees
          </p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900">
            {home.people.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">{user.tenant_name}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Notes to review</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900">
            {home.notes_to_review.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Evidence queue</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Roles to approve</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900">
            {home.roles_to_approve.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Provisional roles</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Correction requests
          </p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900">
            {home.open_corrections.length}
          </p>
          <p className="mt-1 text-xs text-amber-700">Open HR decisions</p>
        </div>
      </section>

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Everyone in the company */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Everyone in the company
            </h2>
            <Badge variant="secondary">{user.tenant_name}</Badge>
          </div>

          {home.people.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                No employees in this company yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Import a CSV roster to add employees.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Employee</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {home.people.map((person) => (
                    <tr key={person.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">
                          {person.name}
                        </p>
                        <p className="text-xs text-slate-500">{person.id}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {person.location}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {roleMap.get(person.role_id) ?? person.role_id}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`/employees/${person.id}/readiness`}
                          className="font-medium text-[#0B4FCD] hover:underline"
                        >
                          Inspect
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right column: Correction requests, Notes to review, Roles to approve */}
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Correction requests
              </h2>
              <span className="text-xs font-medium text-slate-500">
                {home.open_corrections.length}
              </span>
            </div>

            {home.open_corrections.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No open correction requests
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Requests submitted by employees will appear here.
                </p>
              </div>
            ) : (
              <ul className="space-y-3 p-4">
                {home.open_corrections.map((correction: Correction) => {
                  const emp = employeeMap.get(correction.employee_id);
                  const busy = resolvingId === correction.id;

                  return (
                    <li
                      key={correction.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {emp?.name ?? correction.employee_id}
                        </p>
                        <Badge variant="outline">
                          {correction.competency_id}
                        </Badge>
                      </div>
                      <p className="mt-1.5 text-sm text-slate-600">
                        {correction.text}
                      </p>
                      {acceptingId === correction.id ? (
                        <div className="mt-3 space-y-2.5 rounded-lg border border-slate-200 bg-white p-3">
                          <p className="text-xs font-medium text-slate-700">
                            Choose reason for accepting:
                          </p>
                          <input
                            type="text"
                            value={decidedBy}
                            onChange={(e) => setDecidedBy(e.target.value)}
                            placeholder="Who could decide? (optional, e.g. Finance)"
                            disabled={busy}
                            aria-label="Who could decide?"
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                handleResolveCorrection(
                                  correction.id,
                                  true,
                                  "no_authority",
                                  decidedBy
                                )
                              }
                              className="bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
                            >
                              Not allowed to decide
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() =>
                                handleResolveCorrection(
                                  correction.id,
                                  true,
                                  "wrong_evidence"
                                )
                              }
                              className="border-slate-200 bg-white text-slate-800 hover:bg-slate-100"
                            >
                              It did not happen like that
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => {
                                setAcceptingId(null);
                                setDecidedBy("");
                              }}
                              className="text-slate-600"
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3 flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                              setAcceptingId(correction.id);
                              setDecidedBy("");
                            }}
                            className="gap-1 bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Accept</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              handleResolveCorrection(correction.id, false)
                            }
                            className="gap-1 border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </Button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Roles to approve
              </h2>
              <span className="text-xs font-medium text-slate-500">
                {home.roles_to_approve.length}
              </span>
            </div>

            {home.roles_to_approve.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No provisional roles waiting
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {home.roles_to_approve.map((role) => (
                  <li
                    key={role.id}
                    className="flex items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <span className="text-sm font-medium text-slate-900">
                      {role.title}
                    </span>
                    <Link
                      href={`/roles/${role.id}`}
                      className="text-sm font-medium text-[#0B4FCD] hover:underline"
                    >
                      Review
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Notes to review
              </h2>
              <span className="text-xs font-medium text-slate-500">
                {home.notes_to_review.length}
              </span>
            </div>

            {home.notes_to_review.length === 0 ? (
              <div className="px-5 py-8 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No notes waiting for review
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {home.notes_to_review.map((note) => (
                  <li
                    key={note.id}
                    className="flex items-center justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {employeeMap.get(note.employee_id)?.name ??
                          note.employee_id}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {note.date}
                      </p>
                    </div>
                    <Link
                      href={`/notes/${note.id}/review`}
                      className="shrink-0 text-sm font-medium text-[#0B4FCD] hover:underline"
                    >
                      Review
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return <AuthGuard>{(user) => <HomeContent user={user} />}</AuthGuard>;
}
