"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/types";
import type { ImportResult, User } from "@/lib/types";
import { AuthGuard } from "@/components/auth-guard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

function ImportContent({ user }: { user: User }) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csvText, setCsvText] = useState("");
  const [checkedText, setCheckedText] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
          Only HR users can import employees.
        </div>
      </div>
    );
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setResult(null);
    setCheckedText(null);
    try {
      const content = await file.text();
      setFileName(file.name);
      setCsvText(content);
    } catch {
      setError("Could not read the selected file.");
    }
  }

  async function handleCheckFile() {
    if (!csvText.trim()) {
      setError("Upload or paste a CSV file first.");
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const res = await api.importCsv(csvText, true);
      setResult(res);
      setCheckedText(csvText);
    } catch (err) {
      setResult(null);
      setCheckedText(null);
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to check CSV file."
      );
    } finally {
      setChecking(false);
    }
  }

  async function handleCommit() {
    if (!csvText.trim() || !result || result.errors.length > 0) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await api.importCsv(csvText, false);
      setResult(res);
      setCheckedText(csvText);
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to commit employee import."
      );
    } finally {
      setCommitting(false);
    }
  }

  const busy = checking || committing;
  const isCheckedForCurrentText =
    result !== null && checkedText === csvText;
  const canCommit =
    !busy &&
    isCheckedForCurrentText &&
    result.errors.length === 0 &&
    csvText.trim().length > 0;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Upload className="h-5 w-5 text-[#0B4FCD]" />
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              Import employees
            </h1>
          </div>
          <p className="text-sm text-slate-500">
            Upload a CSV for {user.tenant_name}, check every row for errors,
            and commit when clean.
          </p>
        </div>
        <Badge variant="secondary">HR only</Badge>
      </section>

      <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="space-y-2">
          <Label htmlFor="csv-upload">CSV file</Label>
          <p className="text-xs text-slate-500">
            Required columns:{" "}
            <code className="inline-block max-w-full break-all rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700">
              employee_id,name,manager_id,role_id,location
            </code>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              id="csv-upload"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void handleFileChange(e)}
              disabled={busy}
              className="block w-full max-w-md cursor-pointer rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-700 file:mr-3 file:cursor-pointer file:border-0 file:bg-[#0B4FCD] file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-[#0941AA]"
            />
            {fileName && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <FileSpreadsheet className="h-4 w-4 text-[#0B4FCD]" />
                {fileName}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="csv-preview">CSV contents</Label>
          <textarea
            id="csv-preview"
            rows={6}
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              setResult(null);
              setCheckedText(null);
              setError(null);
            }}
            placeholder="employee_id,name,manager_id,role_id,location"
            disabled={busy}
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={busy || !csvText.trim()}
            onClick={() => void handleCheckFile()}
            className="border-slate-200 bg-white text-slate-800"
          >
            {checking ? "Checking file..." : "Check file"}
          </Button>

          <Button
            type="button"
            disabled={!canCommit}
            onClick={() => void handleCommit()}
            className="bg-[#0B4FCD] text-white hover:bg-[#0941AA] disabled:opacity-50"
          >
            {committing ? "Committing..." : "Commit"}
          </Button>
        </div>
      </section>

      {!result && !error && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <p className="text-sm font-medium text-slate-700">
            No file checked yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Upload a CSV file and click Check file to preview row validation.
          </p>
        </div>
      )}

      {result && result.errors.length > 0 && (
        <section className="rounded-xl border border-red-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-200 bg-red-50/70 px-5 py-4">
            <div className="flex items-center gap-2 text-red-800">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <h2 className="text-base font-semibold">
                {result.errors.length}{" "}
                {result.errors.length === 1 ? "error" : "errors"} found in{" "}
                {result.total} {result.total === 1 ? "row" : "rows"}
              </h2>
            </div>
            <span className="text-xs font-medium text-red-700">
              Fix all errors before committing
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Row</th>
                  <th className="px-4 py-3">Field</th>
                  <th className="px-5 py-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {result.errors.map((err, idx) => (
                  <tr key={`${err.row}-${err.field}-${idx}`}>
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-900">
                      {err.row}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {err.field}
                    </td>
                    <td className="px-5 py-3 text-red-700">{err.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {result && result.errors.length === 0 && (
        <section
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 text-slate-900 shadow-xs sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div>
              <h2 className="text-base font-semibold">
                {result.committed
                  ? "Import committed"
                  : "File check passed with 0 errors"}
              </h2>
              <p className="text-sm text-slate-700">
                {result.total} {result.total === 1 ? "row" : "rows"}:{" "}
                <strong>{result.created}</strong> new{" "}
                {result.created === 1 ? "person" : "people"},{" "}
                <strong>{result.updated}</strong> updated.
              </p>
            </div>
          </div>

          {result.committed && (
            <Link
              href="/"
              className="text-sm font-medium text-[#0B4FCD] hover:underline"
            >
              View employees on Home
            </Link>
          )}
        </section>
      )}
    </div>
  );
}

export default function ImportPage() {
  return <AuthGuard>{(user) => <ImportContent user={user} />}</AuthGuard>;
}
