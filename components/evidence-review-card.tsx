"use client";

import { useEffect, useState } from "react";
import { aiApi } from "@/lib/api-ai";
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Check,
  Edit3,
  HelpCircle,
  Quote,
  RefreshCw,
  Save,
  X,
} from "lucide-react";
import { ApiError } from "@/lib/types";
import type { Evidence, Level, ReviewInput, ReviewState } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "cn";

const REVIEW_STATE_STYLES: Record<ReviewState, { label: string; className: string }> = {
  proposed: {
    label: "Proposed",
    className: "border-slate-200 bg-slate-100 text-slate-700",
  },
  accepted: {
    label: "Accepted",
    className: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  rejected: {
    label: "Rejected",
    className: "border-slate-200 bg-slate-100 text-slate-600",
  },
  conflict: {
    label: "Conflict flagged",
    className: "border-purple-200 bg-purple-50 text-purple-700",
  },
  clarification: {
    label: "Clarification requested",
    className: "border-amber-200 bg-amber-50 text-amber-800",
  },
};

interface EvidenceReviewCardProps {
  evidence: Evidence;
  isSelected: boolean;
  canReview: boolean;
  onSelect: () => void;
  onReview: (evidenceId: string, input: ReviewInput) => Promise<void>;
  onReload: () => Promise<void>;
}

export function EvidenceReviewCard({
  evidence,
  isSelected,
  canReview,
  onSelect,
  onReview,
  onReload,
}: EvidenceReviewCardProps) {
  const [editing, setEditing] = useState(false);
  const [sameEvent, setSameEvent] = useState<boolean | undefined>(undefined);
  const [hadAuthority, setHadAuthority] = useState<boolean | null>(
    evidence.had_authority
  );
  const [hadOpportunity, setHadOpportunity] = useState<boolean | null>(
    evidence.had_opportunity
  );
  const [action, setAction] = useState(evidence.action);
  const [outcome, setOutcome] = useState(evidence.outcome ?? "");
  const [competencyId, setCompetencyId] = useState(evidence.competency_id);
  const [observedLevel, setObservedLevel] = useState<Level | "">(
    evidence.observed_level ?? ""
  );
  const [direction, setDirection] = useState<Evidence["direction"]>(
    evidence.direction
  );
  const [behaviourId, setBehaviourId] = useState(evidence.behaviour_id ?? "");
  const [behaviours, setBehaviours] = useState<{ id: string; text: string }[]>([]);
  // The list of the Master RAG for this skill and level. It stays inside this app.
  useEffect(() => {
    if (!editing || !observedLevel) return;
    let live = true;
    aiApi.listBehaviours(competencyId.trim().toUpperCase(), observedLevel).then((l) => live && setBehaviours(l)).catch(() => live && setBehaviours([]));
    return () => { live = false };
  }, [editing, competencyId, observedLevel]);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isConflictError, setIsConflictError] = useState(false);

  const stateBadge = REVIEW_STATE_STYLES[evidence.review_state];
  const isSupport = evidence.direction === "supporting";
  const showContraryQuestions =
    evidence.direction === "contrary" || (editing && direction === "contrary");
  const needsSameEventChoice =
    evidence.possible_same_event_id !== null && sameEvent === undefined;

  // Accepting twice changes nothing, so the button is hidden until something is changed.
  const alreadyAccepted =
    evidence.review_state === "accepted" &&
    sameEvent === undefined &&
    hadAuthority === evidence.had_authority &&
    hadOpportunity === evidence.had_opportunity;

  function openEdit() {
    setAction(evidence.action);
    setOutcome(evidence.outcome ?? "");
    setCompetencyId(evidence.competency_id);
    setObservedLevel(evidence.observed_level ?? "");
    setDirection(evidence.direction);
    setBehaviourId(evidence.behaviour_id ?? "");
    setHadAuthority(evidence.had_authority);
    setHadOpportunity(evidence.had_opportunity);
    setError(null);
    setIsConflictError(false);
    setEditing(true);
    onSelect();
  }

  async function submitDecision(
    decision: ReviewInput["decision"],
    changes?: ReviewInput["changes"]
  ) {
    setSubmitting(decision);
    setError(null);
    setIsConflictError(false);
    try {
      const authorityChanged =
        hadAuthority !== evidence.had_authority ||
        hadOpportunity !== evidence.had_opportunity;
      const effectiveDecision =
        decision === "accept" && showContraryQuestions && authorityChanged
          ? "edit"
          : decision;
      const extraAuthorityChanges =
        (effectiveDecision === "edit" || decision === "edit") &&
        showContraryQuestions
          ? {
              had_authority: hadAuthority,
              had_opportunity: hadOpportunity,
            }
          : {};
      const payload = {
        decision: effectiveDecision,
        expected_version: evidence.version,
        ...(changes || Object.keys(extraAuthorityChanges).length > 0
          ? { changes: { ...changes, ...extraAuthorityChanges } }
          : {}),
        ...(sameEvent !== undefined ? { same_event: sameEvent } : {}),
      } as ReviewInput;

      await onReview(evidence.id, payload);
      if (decision === "edit") {
        setEditing(false);
      }
      setSameEvent(undefined);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError("Someone changed this. Reload.");
        setIsConflictError(true);
      } else if (err instanceof ApiError || err instanceof Error) {
        setError(err.message);
      } else {
        setError("Could not save review decision.");
      }
    } finally {
      setSubmitting(null);
    }
  }

  function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!action.trim() || !competencyId.trim()) {
      setError("Action and competency ID are required.");
      return;
    }
    void submitDecision("edit", {
      action: action.trim(),
      outcome: outcome.trim() ? outcome.trim() : null,
      competency_id: competencyId.trim().toUpperCase(),
      observed_level: observedLevel || null,
      direction,
      ...(behaviours.length || !observedLevel ? { behaviour_id: observedLevel && behaviours.some((b) => b.id === behaviourId) ? behaviourId : null } : {}),
    });
  }

  return (
    <article
      onClick={onSelect}
      data-evidence-id={evidence.id}
      className={cn(
        "rounded-xl border bg-white p-5 shadow-xs transition-colors",
        isSelected
          ? "border-[#0B4FCD] ring-2 ring-[#0B4FCD]/15"
          : "border-slate-200 hover:border-slate-300"
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
            {evidence.competency_id}
          </span>
          {evidence.observed_level && (
            <Badge variant="outline">{evidence.observed_level}</Badge>
          )}
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
              isSupport
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-amber-200 bg-amber-50 text-amber-800"
            )}
          >
            {isSupport ? "Supports" : "Goes against"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">v{evidence.version}</Badge>
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
              stateBadge.className
            )}
          >
            {stateBadge.label}
          </span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <Calendar className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-medium text-slate-700">{evidence.event_date}</span>
        <span>&middot;</span>
        <span className="capitalize">Quality: {evidence.quality}</span>
      </div>

      <blockquote className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm italic text-slate-800">
        <Quote className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span>&ldquo;{evidence.excerpt}&rdquo;</span>
      </blockquote>

      {!editing ? (
        <div className="mt-3 space-y-2 text-sm">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Action
            </p>
            <p className="mt-0.5 font-medium text-slate-900">
              {evidence.action}
            </p>
          </div>
          {evidence.outcome && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Outcome
              </p>
              <p className="mt-0.5 text-slate-700">{evidence.outcome}</p>
            </div>
          )}
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Rationale
            </p>
            <p className="mt-0.5 text-slate-600">{evidence.rationale}</p>
            {evidence.behaviour_text && (
              <p className="mt-1 text-slate-500">
                Fits: {evidence.behaviour_text}
              </p>
            )}
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleEditSubmit}
          onClick={(e) => e.stopPropagation()}
          className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50/80 p-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor={`action-${evidence.id}`}>Action</Label>
            <textarea
              id={`action-${evidence.id}`}
              rows={2}
              value={action}
              onChange={(e) => setAction(e.target.value)}
              disabled={submitting !== null}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`outcome-${evidence.id}`}>Outcome (optional)</Label>
            <Input
              id={`outcome-${evidence.id}`}
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              disabled={submitting !== null}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor={`comp-${evidence.id}`}>Competency ID</Label>
              <Input
                id={`comp-${evidence.id}`}
                value={competencyId}
                onChange={(e) => setCompetencyId(e.target.value)}
                disabled={submitting !== null}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`level-${evidence.id}`}>Observed level</Label>
              <select
                id={`level-${evidence.id}`}
                value={observedLevel}
                onChange={(e) =>
                  setObservedLevel(e.target.value as Level | "")
                }
                disabled={submitting !== null}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
              >
                <option value="">None</option>
                <option value="L1">L1</option>
                <option value="L2">L2</option>
                <option value="L3">L3</option>
                <option value="L4">L4</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`dir-${evidence.id}`}>Direction</Label>
              <select
                id={`dir-${evidence.id}`}
                value={direction}
                onChange={(e) =>
                  setDirection(e.target.value as Evidence["direction"])
                }
                disabled={submitting !== null}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
              >
                <option value="supporting">Supports</option>
                <option value="contrary">Goes against</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`beh-${evidence.id}`}>Which behaviour of the standard is this about? (optional)</Label>
            <select
              id={`beh-${evidence.id}`}
              value={behaviours.some((b) => b.id === behaviourId) ? behaviourId : ""}
              onChange={(e) => setBehaviourId(e.target.value)}
              disabled={submitting !== null || !observedLevel}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
            >
              <option value="">Not chosen</option>
              {(observedLevel ? behaviours : []).map((b) => <option key={b.id} value={b.id}>{b.text}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={submitting !== null}
              className="gap-1.5 bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{submitting === "edit" ? "Saving..." : "Save edit"}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={submitting !== null}
              onClick={() => setEditing(false)}
              className="border-slate-200 bg-white text-slate-700"
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {showContraryQuestions && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-900">
              Was allowed to decide?
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { label: "Yes", value: true },
                  { label: "No", value: false },
                  { label: "Not known", value: null },
                ] as const
              ).map((opt) => (
                <Button
                  key={opt.label}
                  type="button"
                  size="sm"
                  variant={hadAuthority === opt.value ? "default" : "outline"}
                  disabled={!canReview || submitting !== null}
                  onClick={() => setHadAuthority(opt.value)}
                  className={
                    hadAuthority === opt.value
                      ? "bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
                      : "border-slate-200 bg-white text-slate-700"
                  }
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-900">
              Had a fair chance?
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { label: "Yes", value: true },
                  { label: "No", value: false },
                  { label: "Not known", value: null },
                ] as const
              ).map((opt) => (
                <Button
                  key={opt.label}
                  type="button"
                  size="sm"
                  variant={hadOpportunity === opt.value ? "default" : "outline"}
                  disabled={!canReview || submitting !== null}
                  onClick={() => setHadOpportunity(opt.value)}
                  className={
                    hadOpportunity === opt.value
                      ? "bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
                      : "border-slate-200 bg-white text-slate-700"
                  }
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>
        </div>
      )}

      {evidence.possible_same_event_id !== null && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5"
        >
          <div>
            <p className="text-sm font-medium text-slate-900">Same event?</p>
            <p className="text-xs text-slate-600">
              Matches a possible earlier event for this person
              {needsSameEventChoice && " — select Yes or No to enable Accept"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={sameEvent === true ? "default" : "outline"}
              onClick={() => setSameEvent(true)}
              className={
                sameEvent === true
                  ? "bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
                  : "border-slate-200 bg-white text-slate-700"
              }
            >
              Yes
            </Button>
            <Button
              type="button"
              size="sm"
              variant={sameEvent === false ? "default" : "outline"}
              onClick={() => setSameEvent(false)}
              className={
                sameEvent === false
                  ? "bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
                  : "border-slate-200 bg-white text-slate-700"
              }
            >
              No
            </Button>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          onClick={(e) => e.stopPropagation()}
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          {isConflictError && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setError(null);
                setIsConflictError(false);
                void onReload();
              }}
              className="gap-1.5 border-red-200 bg-white text-red-800 hover:bg-red-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Reload</span>
            </Button>
          )}
        </div>
      )}

      {canReview ? (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4"
        >
{alreadyAccepted ? (
            <span role="status" className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
              <Check className="h-3.5 w-3.5" />
              Accepted. It now counts.
            </span>
          ) : (
          <Button
            type="button"
            size="sm"
            disabled={submitting !== null || needsSameEventChoice}
            onClick={() => void submitDecision("accept")}
            className="gap-1.5 bg-[#0B4FCD] text-white hover:bg-[#0941AA] disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{submitting === "accept" ? "Saving..." : "Accept"}</span>
          </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={submitting !== null}
            onClick={openEdit}
            className="gap-1.5 border-slate-200 bg-white text-slate-700"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>Edit</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={submitting !== null}
            onClick={() => void submitDecision("reject")}
            className="gap-1.5 border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
          >
            <X className="h-3.5 w-3.5" />
            <span>{submitting === "reject" ? "Saving..." : "Reject"}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={submitting !== null}
            onClick={() => void submitDecision("conflict")}
            className="gap-1.5 border-purple-200 bg-white text-purple-700 hover:bg-purple-50"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>
              {submitting === "conflict" ? "Saving..." : "Flag conflict"}
            </span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={submitting !== null}
            onClick={() => void submitDecision("clarify")}
            className="gap-1.5 border-amber-200 bg-white text-amber-800 hover:bg-amber-50"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>
              {submitting === "clarify"
                ? "Saving..."
                : "Ask for clarification"}
            </span>
          </Button>
        </div>
      ) : (
        <p className="mt-4 border-t border-slate-200 pt-3 text-xs text-slate-500">
          Review actions are available to managers and HR (excluding notes
          about yourself).
        </p>
      )}
    </article>
  );
}
