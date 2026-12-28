"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  Save,
  Send,
} from "lucide-react";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/types";
import type { Employee, NoteType, Question, User } from "@/lib/types";
import { AuthGuard } from "@/components/auth-guard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const NOTE_TYPES: { value: NoteType; label: string }[] = [
  { value: "one_to_one", label: "One-to-one" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "project", label: "Project" },
  { value: "other", label: "Other" },
];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function getLocalDateString(d = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function NewNoteForm({ user }: { user: User }) {
  const searchParams = useSearchParams();
  const initialDraftId = searchParams.get("id");

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);

  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState(() => getLocalDateString());
  const [noteType, setNoteType] = useState<NoteType>("one_to_one");
  const [text, setText] = useState("");

  const [draftId, setDraftId] = useState<string | null>(null);
  const [submittedTextSnapshot, setSubmittedTextSnapshot] = useState<
    string | null
  >(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftSavedMsg, setDraftSavedMsg] = useState<string | null>(null);

  const [phase, setPhase] = useState<"idle" | "reading" | "done" | "failed">(
    "idle"
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [jobError, setJobError] = useState<string | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [answeringId, setAnsweringId] = useState<string | null>(null);
  const [questionError, setQuestionError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const actionLockRef = useRef(false);
  const draftIdRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchInitialData = useCallback(async () => {
    const list = await api.listEmployees();
    const existing = initialDraftId
      ? await api.getConversation(initialDraftId)
      : null;
    return { list, existing };
  }, [initialDraftId]);

  const applyInitialData = useCallback(
    ({
      list,
      existing,
    }: {
      list: Employee[];
      existing: Awaited<ReturnType<typeof api.getConversation>> | null;
    }) => {
      setEmployees(list);
      if (existing) {
        setDraftId(existing.id);
        draftIdRef.current = existing.id;
        setEmployeeId(existing.employee_id);
        setDate(existing.date);
        setNoteType(existing.type);
        setText(existing.text);
        if (existing.status === "submitted") {
          setSubmittedTextSnapshot(existing.text);
        }
      } else if (list.length > 0) {
        const preferred =
          list.find((e) => e.id === user.employee_id)?.id ?? list[0].id;
        setEmployeeId(preferred);
      }
      setInitError(null);
    },
    [user.employee_id]
  );

  useEffect(() => {
    let active = true;
    if (user.role === "admin") {
      Promise.resolve().then(() => {
        if (active) setLoadingInit(false);
      });
      return () => {
        active = false;
      };
    }

    fetchInitialData()
      .then((res) => {
        if (!active) return;
        applyInitialData(res);
      })
      .catch((err) => {
        if (!active) return;
        setInitError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Unable to load employees."
        );
      })
      .finally(() => {
        if (active) setLoadingInit(false);
      });

    return () => {
      active = false;
    };
  }, [applyInitialData, fetchInitialData, user.role]);

  function retryLoadInitial() {
    setLoadingInit(true);
    setInitError(null);
    fetchInitialData()
      .then((res) => {
        if (!mountedRef.current) return;
        applyInitialData(res);
      })
      .catch((err) => {
        if (!mountedRef.current) return;
        setInitError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Unable to load employees."
        );
      })
      .finally(() => {
        if (mountedRef.current) setLoadingInit(false);
      });
  }

  async function handleSaveDraft() {
    if (actionLockRef.current || phase === "reading") return;
    if (!employeeId) {
      setFormError("Select an employee first.");
      return;
    }
    actionLockRef.current = true;
    setSavingDraft(true);
    setFormError(null);
    setDraftSavedMsg(null);
    try {
      const saved = await api.saveDraft({
        ...(draftIdRef.current ? { id: draftIdRef.current } : {}),
        employee_id: employeeId,
        date,
        type: noteType,
        text,
      });
      if (!mountedRef.current) return;
      draftIdRef.current = saved.id;
      setDraftId(saved.id);
      setDraftSavedMsg("Draft saved.");
    } catch (err) {
      if (!mountedRef.current) return;
      setFormError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Could not save draft."
      );
    } finally {
      if (mountedRef.current) setSavingDraft(false);
      actionLockRef.current = false;
    }
  }

  async function runSubmitOrRetry(isRetry: boolean) {
    if (actionLockRef.current) return;
    if (!employeeId) {
      setFormError("Select an employee first.");
      return;
    }
    if (!text.trim()) {
      setFormError("Write a note first.");
      return;
    }

    actionLockRef.current = true;
    setFormError(null);
    setJobError(null);
    setDraftSavedMsg(null);
    setPhase("reading");

    try {
      let conversationId = draftIdRef.current;

      // Save draft first unless we are retrying the exact same already-submitted note.
      const textChangedAfterSubmit =
        submittedTextSnapshot !== null && submittedTextSnapshot !== text;

      if (!conversationId || !isRetry || textChangedAfterSubmit) {
        try {
          const saved = await api.saveDraft({
            ...(conversationId && !textChangedAfterSubmit
              ? { id: conversationId }
              : {}),
            employee_id: employeeId,
            date,
            type: noteType,
            text,
          });
          conversationId = saved.id;
          draftIdRef.current = saved.id;
          if (mountedRef.current) setDraftId(saved.id);
        } catch (err) {
          // If the note was already marked submitted on a previous failed job and text is unchanged, proceed to analyzeNote.
          if (
            !(err instanceof ApiError && err.status === 409 && conversationId)
          ) {
            throw err;
          }
        }
      }

      if (!conversationId) {
        throw new Error("Could not create note.");
      }

      if (mountedRef.current) {
        setSubmittedTextSnapshot(text);
      }

      let job = await api.analyzeNote(conversationId);

      while (
        mountedRef.current &&
        job.status !== "done" &&
        job.status !== "failed"
      ) {
        await sleep(1000);
        if (!mountedRef.current) return;
        job = await api.getJob(job.id);
      }

      if (!mountedRef.current) return;

      if (job.status === "failed") {
        setPhase("failed");
        setJobError(
          job.error ?? "The AI could not read this note. Your note is saved."
        );
        return;
      }

      const evRes = await api.getEvidence(conversationId);
      if (!mountedRef.current) return;
      setQuestions(evRes.questions.slice(0, 2));
      setPhase("done");
    } catch (err) {
      if (!mountedRef.current) return;
      setPhase("idle");
      setFormError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to submit note."
      );
    } finally {
      actionLockRef.current = false;
    }
  }

  async function handleQuestion(questionId: string, answer: string | null) {
    if (!draftIdRef.current) return;
    setAnsweringId(questionId);
    setQuestionError(null);
    try {
      await api.answerQuestion(draftIdRef.current, questionId, answer);
      if (!mountedRef.current) return;
      setQuestions((prev) => prev.filter((q) => q.id !== questionId));
    } catch (err) {
      if (!mountedRef.current) return;
      setQuestionError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Could not save answer."
      );
    } finally {
      if (mountedRef.current) setAnsweringId(null);
    }
  }

  function handleResetForNewNote() {
    draftIdRef.current = null;
    setDraftId(null);
    setSubmittedTextSnapshot(null);
    setText("");
    setQuestions([]);
    setAnswers({});
    setFormError(null);
    setJobError(null);
    setDraftSavedMsg(null);
    setPhase("idle");
  }

  if (user.role === "admin") {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <p className="text-sm font-medium text-slate-800">
          Admins do not create performance notes.
        </p>
        <Link
          href="/admin"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-[#0B4FCD] hover:underline"
        >
          <span>Go to Admin</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  if (loadingInit) {
    return (
      <div
        className="space-y-4"
        aria-busy="true"
        aria-label="Loading note editor"
      >
        <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (initError) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-5 text-red-800 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium">Unable to load note editor</p>
            <p className="text-sm text-red-700">{initError}</p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={retryLoadInitial}
          className="gap-1.5 border-red-200 bg-white text-red-800 hover:bg-red-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </Button>
      </div>
    );
  }

  if (employees.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <p className="text-sm font-medium text-slate-800">
          No employees available to write a note for
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Ask HR to import or assign employees first.
        </p>
      </div>
    );
  }

  const isBusy = savingDraft || phase === "reading";
  const isDone = phase === "done";

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#0B4FCD]" />
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
              New note
            </h1>
          </div>
          <p className="text-sm text-slate-500">
            Record real work observations to extract evidence for role
            readiness.
          </p>
        </div>
        {draftId && (
          <Badge variant="outline" className="font-mono">
            {draftId}
          </Badge>
        )}
      </section>

      {phase === "reading" && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-5 py-4 text-sm font-medium text-[#0B4FCD]"
        >
          <Loader2 className="h-5 w-5 animate-spin shrink-0" />
          <span>Reading the note…</span>
        </div>
      )}

      {phase === "failed" && (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 p-5 text-red-800 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-medium">Could not analyze the note</p>
              <p className="text-sm text-red-700">
                {jobError ?? "Something went wrong. Your note text is saved."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            onClick={() => void runSubmitOrRetry(true)}
            className="gap-1.5 bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {isDone && (
        <section className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {user.role === "employee"
                    ? "Sent for review"
                    : "Note ready for review"}
                </h2>
                <p className="text-sm text-slate-600">
                  {user.role === "employee"
                    ? "Your manager or HR can now review the extracted evidence."
                    : "Evidence has been extracted and is ready on the review page."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(user.role === "manager" || user.role === "hr") && draftId && (
                <Link
                  href={`/notes/${draftId}/review`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B4FCD] px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-[#0941AA]"
                >
                  <span>Go to review</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetForNewNote}
                className="border-slate-200 bg-white text-slate-700"
              >
                Write another note
              </Button>
            </div>
          </div>

          {questions.length > 0 && (
            <div className="space-y-3 border-t border-emerald-200 pt-4">
              <p className="text-sm font-semibold text-slate-900">
                Optional follow-up questions ({questions.length})
              </p>
              {questionError && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 text-xs text-red-700"
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{questionError}</span>
                </p>
              )}
              {questions.map((q) => {
                const busy = answeringId === q.id;
                return (
                  <div
                    key={q.id}
                    className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-4"
                  >
                    <Label htmlFor={`q-${q.id}`} className="text-slate-900">
                      {q.text}
                    </Label>
                    <Input
                      id={`q-${q.id}`}
                      value={answers[q.id] ?? ""}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional answer..."
                      disabled={busy}
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy || !(answers[q.id] ?? "").trim()}
                        onClick={() =>
                          void handleQuestion(q.id, (answers[q.id] ?? "").trim())
                        }
                        className="bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
                      >
                        {busy ? "Saving..." : "Save answer"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void handleQuestion(q.id, null)}
                        className="border-slate-200 bg-white text-slate-700"
                      >
                        Skip
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {!isDone && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSubmitOrRetry(phase === "failed");
          }}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
        >
          {formError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {draftSavedMsg && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{draftSavedMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="note-employee">Employee</Label>
              <select
                id="note-employee"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                disabled={isBusy}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.id})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="note-date">Date</Label>
              <Input
                id="note-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={isBusy}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="note-type">Type</Label>
              <select
                id="note-type"
                value={noteType}
                onChange={(e) => setNoteType(e.target.value as NoteType)}
                disabled={isBusy}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
              >
                {NOTE_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="note-text">Note text</Label>
            <textarea
              id="note-text"
              rows={6}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write what happened, what decisions were taken, and the outcome..."
              disabled={isBusy}
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => void handleSaveDraft()}
              className="gap-1.5 border-slate-200 bg-white text-slate-700"
            >
              <Save className="h-4 w-4" />
              <span>{savingDraft ? "Saving..." : "Save draft"}</span>
            </Button>

            <Button
              type="submit"
              disabled={isBusy}
              className="gap-1.5 bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
            >
              <Send className="h-4 w-4" />
              <span>{phase === "reading" ? "Submitting..." : "Submit"}</span>
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function NewNotePage() {
  return (
    <AuthGuard>
      {(user) => (
        <Suspense
          fallback={
            <div className="space-y-4">
              <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
              <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
            </div>
          }
        >
          <NewNoteForm user={user} />
        </Suspense>
      )}
    </AuthGuard>
  );
}
