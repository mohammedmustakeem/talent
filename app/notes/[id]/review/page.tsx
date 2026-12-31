"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  FileText,
  RefreshCw,
} from "lucide-react";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/types";
import type {
  Conversation,
  Evidence,
  EvidenceResponse,
  ReviewInput,
  User,
} from "@/lib/types";
import { AuthGuard } from "@/components/auth-guard";
import { EvidenceReviewCard } from "@/components/evidence-review-card";
import { AnswersBox, UnreadNoteForm } from "@/components/unread-note";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

function HighlightedNoteText({
  text,
  evidence,
  selectedId,
}: {
  text: string;
  evidence: Evidence[];
  selectedId: string | null;
}) {
  const active =
    evidence.find((e) => e.id === selectedId) ?? evidence[0] ?? null;

  if (!active) {
    return (
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
        {text}
      </p>
    );
  }

  const start = Math.max(0, Math.min(active.excerpt_start, text.length));
  const end = Math.max(start, Math.min(active.excerpt_end, text.length));

  if (start >= end) {
    return (
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
        {text}
      </p>
    );
  }

  const before = text.slice(0, start);
  const highlighted = text.slice(start, end);
  const after = text.slice(end);

  return (
    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
      <span>{before}</span>
      <mark
        data-active-excerpt={active.id}
        className="rounded bg-amber-200/85 px-1 py-0.5 text-slate-950 ring-1 ring-amber-400/70"
      >
        {highlighted}
      </mark>
      <span>{after}</span>
    </p>
  );
}

function ReviewContent({ user }: { user: User }) {
  const params = useParams<{ id: string }>();
  const conversationId = params.id;

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [answers, setAnswers] = useState<EvidenceResponse["answers"]>([]);
  const [unread, setUnread] = useState(false);
  const [competencies, setCompetencies] = useState<
    { id: string; title: string }[]
  >([]);
  const [selectedEvidenceId, setSelectedEvidenceId] = useState<string | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isReviewerRole = user.role === "manager" || user.role === "hr";

  const loadData = useCallback(async () => {
    try {
      const [conv, evRes, compList] = await Promise.all([
        api.getConversation(conversationId),
        api.getEvidence(conversationId),
        isReviewerRole
          ? api.listCompetencies().catch(() => [])
          : Promise.resolve([]),
      ]);
      setConversation(conv);
      setEvidence(evRes.evidence);
      setAnswers(evRes.answers ?? []);
      setUnread(Boolean(evRes.unread));
      setCompetencies(compList);
      setSelectedEvidenceId((prev) =>
        prev && evRes.evidence.some((e) => e.id === prev)
          ? prev
          : (evRes.evidence[0]?.id ?? null)
      );
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to load note review."
      );
    } finally {
      setLoading(false);
    }
  }, [conversationId, isReviewerRole]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getConversation(conversationId),
      api.getEvidence(conversationId),
      isReviewerRole
        ? api.listCompetencies().catch(() => [])
        : Promise.resolve([]),
    ])
      .then(([conv, evRes, compList]) => {
        if (!active) return;
        setConversation(conv);
        setEvidence(evRes.evidence);
        setAnswers(evRes.answers ?? []);
        setUnread(Boolean(evRes.unread));
        setCompetencies(compList);
        setSelectedEvidenceId(evRes.evidence[0]?.id ?? null);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Unable to load note review."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [conversationId, isReviewerRole]);

  async function handleReview(evidenceId: string, input: ReviewInput) {
    const updated = await api.reviewEvidence(evidenceId, input);
    setEvidence((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  }

  function retryLoad() {
    setLoading(true);
    setError(null);
    void loadData();
  }

  if (loading) {
    return (
      <div
        className="space-y-4"
        aria-busy="true"
        aria-label="Loading evidence review"
      >
        <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-5" />
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white lg:col-span-7" />
        </div>
      </div>
    );
  }

  if (error || !conversation) {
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
              <p className="font-medium">Unable to load note review</p>
              <p className="text-sm text-red-700">
                {error ?? "Note not found."}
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
      </div>
    );
  }

  const canReview =
    (user.role === "manager" || user.role === "hr") &&
    conversation.employee_id !== user.employee_id;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Home</span>
            </Link>
            <span className="text-slate-300">/</span>
            <span className="text-xs font-medium text-slate-500">
              Evidence review
            </span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
            Evidence Review
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <span>{conversation.date}</span>
            <span>&middot;</span>
            <span className="capitalize">
              {conversation.type.replaceAll("_", " ")}
            </span>
            <span>&middot;</span>
            <span className="capitalize">
              Author: {conversation.author_role}
            </span>
            <span>&middot;</span>
            <Link
              href={`/employees/${conversation.employee_id}/readiness`}
              className="font-medium text-[#0B4FCD] hover:underline"
            >
              Employee {conversation.employee_id} readiness
            </Link>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="capitalize">
            {conversation.status}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadData()}
            className="gap-1.5 border-slate-200 bg-white text-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Reload</span>
          </Button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: full note with source sentence highlighted */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:sticky lg:top-24 lg:col-span-5 lg:self-start">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#0B4FCD]" />
              <h2 className="text-base font-semibold text-slate-900">
                Full note
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Source sentence highlighted
            </span>
          </div>

          <div className="mt-4">
            <HighlightedNoteText
              text={conversation.text}
              evidence={evidence}
              selectedId={selectedEvidenceId}
            />
          </div>
        </section>

        {/* Right: one card per evidence item */}
        <section className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Evidence items ({evidence.length})
            </h2>
            <span className="text-xs text-slate-500">
              Click a card to highlight its source in the note
            </span>
          </div>

          <AnswersBox answers={answers} />

          {unread && canReview && (
            <UnreadNoteForm
              conversationId={conversation.id}
              noteDate={conversation.date}
              competencies={competencies}
              onSaved={() => void loadData()}
            />
          )}

          {evidence.length === 0 ? (
            !(unread && canReview) && (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
                <p className="text-sm font-medium text-slate-700">
                  No evidence items for this note yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Evidence cards appear once the submitted note has been
                  analyzed.
                </p>
              </div>
            )
          ) : (
            <div className="space-y-4">
              {evidence.map((ev) => (
                <EvidenceReviewCard
                  key={`${ev.id}-${ev.version}`}
                  evidence={ev}
                  isSelected={selectedEvidenceId === ev.id}
                  canReview={canReview}
                  onSelect={() => setSelectedEvidenceId(ev.id)}
                  onReview={handleReview}
                  onReload={loadData}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function NoteReviewPage() {
  return <AuthGuard>{(user) => <ReviewContent user={user} />}</AuthGuard>;
}
