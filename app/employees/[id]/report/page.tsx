"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { ReportView } from "@/components/report-view";
import type { User } from "@/lib/types";

function Content({ user }: { user: User }) {
  const { id } = useParams<{ id: string }>();
  return <ReportView key={id} user={user} employeeId={id} startRole={useSearchParams().get("role")} />;
}
export default function ReportPage() {
  return <AuthGuard>{(user) => <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}><Content user={user} /></Suspense>}</AuthGuard>;
}
