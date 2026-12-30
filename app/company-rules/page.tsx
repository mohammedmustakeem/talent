"use client";

import { AuthGuard } from "@/components/auth-guard";
import { CompanyRulesPanel } from "@/components/company-rules";

export default function CompanyRulesPage() {
  return <AuthGuard>{(user) => (user.role === "hr" ? <CompanyRulesPanel /> : <p role="alert" className="text-sm text-red-700">Only HR can open the company rules.</p>)}</AuthGuard>;
}
