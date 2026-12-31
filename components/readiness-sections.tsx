"use client";

import { useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  MessageSquarePlus,
  Quote,
  Save,
  X,
} from "lucide-react";
import type {
  Action,
  Evidence,
  Profile,
  Requirement,
  UserRole,
} from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface RequirementRowProps {
  requirement: Requirement;
  evidenceList: Evidence[];
  canRequestCorrection: boolean;
  onSubmitCorrection: (competencyId: string, text: string) => Promise<void>;
}

export function RequirementRow({
  requirement,
  evidenceList,
  canRequestCorrection,
  onSubmitCorrection,
}: RequirementRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionText, setCorrectionText] = useState("");
  const [correctionError, setCorrectionError] = useState<string | null>(null);
  const [correctionSuccess, setCorrectionSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const linkedEvidence = evidenceList.filter(
    (ev) =>
      requirement.supporting_evidence_ids.includes(ev.id) ||
      requirement.contrary_evidence_ids.includes(ev.id) ||
      ev.competency_id === requirement.competency_id
  );

  async function handleCorrectionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!correctionText.trim()) {
      setCorrectionError("Explain what is wrong before submitting.");
      return;
    }
    setSubmitting(true);
    setCorrectionError(null);
    setCorrectionSuccess(null);
    try {
      await onSubmitCorrection(requirement.competency_id, correctionText.trim());
      setCorrectionText("");
      setCorrectionOpen(false);
      setCorrectionSuccess("Correction request submitted for HR review.");
    } catch (err) {
      setCorrectionError(
        err instanceof Error ? err.message : "Could not submit correction."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white transition-colors">
      <div className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="flex flex-1 items-start gap-2.5 text-left"
          >
            <span className="mt-0.5 rounded p-0.5 text-slate-400">
              {expanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                  {requirement.competency_id}
                </span>
                <h3 className="text-sm font-semibold text-slate-900 sm:text-base">
                  {requirement.title}
                </h3>
                <span className="text-xs text-slate-500">
                  Target {requirement.expected_level}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2 sm:gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    What happened
                  </p>
                  <p className="mt-0.5 text-slate-700">
                    {requirement.actual ?? "No recorded example yet."}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    What is missing
                  </p>
                  <p className="mt-0.5 text-slate-700">
                    {requirement.remaining_difference ?? "Nothing missing."}
                  </p>
                </div>
              </div>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2 pl-7 sm:flex-col sm:items-end sm:pl-0">
            <StatusBadge status={requirement.status} />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="text-xs font-medium text-[#0B4FCD] hover:underline"
              >
                {expanded
                  ? "Hide evidence"
                  : `View evidence (${linkedEvidence.length})`}
              </button>
              {canRequestCorrection && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setCorrectionOpen((prev) => !prev);
                    setCorrectionError(null);
                  }}
                  className="h-7 gap-1 border-slate-200 px-2.5 text-xs text-slate-700"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  <span>Request correction</span>
                </Button>
              )}
            </div>
          </div>
        </div>

        {correctionSuccess && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{correctionSuccess}</span>
          </div>
        )}

        {correctionOpen && canRequestCorrection && (
          <form
            onSubmit={handleCorrectionSubmit}
            className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5"
          >
            <div className="flex items-center justify-between">
              <Label
                htmlFor={`correction-${requirement.competency_id}`}
                className="text-xs font-semibold text-slate-800"
              >
                Request correction on {requirement.competency_id}
              </Label>
              <button
                type="button"
                onClick={() => setCorrectionOpen(false)}
                aria-label="Cancel correction request"
                className="rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              id={`correction-${requirement.competency_id}`}
              rows={3}
              value={correctionText}
              onChange={(e) => setCorrectionText(e.target.value)}
              placeholder="Explain the missing context or why this requirement assessment should be reviewed..."
              disabled={submitting}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
            />
            {correctionError && (
              <p className="flex items-center gap-1.5 text-xs text-red-700">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{correctionError}</span>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                size="sm"
                disabled={submitting}
                className="bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
              >
                {submitting ? "Submitting..." : "Submit correction"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={submitting}
                onClick={() => setCorrectionOpen(false)}
                className="border-slate-200 bg-white text-slate-700"
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
      </div>

      {expanded && (
        <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-4 sm:px-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Evidence for {requirement.competency_id}
          </p>
          {linkedEvidence.length === 0 ? (
            <p className="text-sm text-slate-500">
              No evidence linked to this requirement yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {linkedEvidence.map((ev) => {
                const isSupport = ev.direction === "supporting";
                return (
                  <li
                    key={ev.id}
                    className="rounded-lg border border-slate-200 bg-white p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        <span className="font-medium text-slate-700">
                          {ev.event_date}
                        </span>
                        <span>&middot;</span>
                        <span className="capitalize">
                          {ev.source.author_role} note
                        </span>
                      </div>
                      <span
                        className={
                          isSupport
                            ? "inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
                            : "inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800"
                        }
                      >
                        {isSupport ? "Supports" : "Goes against"}
                      </span>
                    </div>

                    <blockquote className="mt-2.5 flex items-start gap-2 rounded-md border border-slate-100 bg-slate-50 px-3 py-2 text-sm italic text-slate-800">
                      <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>&ldquo;{ev.excerpt}&rdquo;</span>
                    </blockquote>

                    <p className="mt-2 text-xs text-slate-600">{ev.rationale}</p>
                    {ev.behaviour_text && (
                      <p className="mt-1 text-xs text-slate-600">
                        <strong>Behaviour in the standard:</strong> {ev.behaviour_text}
                      </p>
                    )}

                    {(ev.had_authority === false ||
                      ev.had_opportunity === false) && (
                      <p className="mt-1.5 text-xs font-medium text-[#0B4FCD]">
                        Authority or opportunity constraint recorded on this
                        evidence.
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

interface NextActionCardProps {
  suggestion?: string | null;
  action: Action | null;
  onSaveAction: (updated: Action) => Promise<void>;
}

export function NextActionCard({ suggestion, action, onSaveAction }: NextActionCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Action | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEdit() {
    if (!action) return;
    setDraft({ ...action });
    setError(null);
    setEditing(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveAction(draft);
      setEditing(false);
      setDraft(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save next action."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">Next action</h2>
        {action && !editing && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={startEdit}
            className="gap-1.5 border-slate-200 bg-white text-slate-700"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>Edit</span>
          </Button>
        )}
      </div>

      {!action ? (
        <p className="mt-2 text-sm text-slate-500">
          {suggestion
            ? `A first step to try: ${suggestion} This is only a suggestion. It is not saved and nobody else sees it.`
            : "No next action has been created for this role yet."}
        </p>
      ) : editing && draft ? (
        <form onSubmit={handleSave} className="mt-4 space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="action-text">Action</Label>
            <textarea
              id="action-text"
              rows={2}
              value={draft.text}
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              disabled={saving}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="action-owner">Owner</Label>
              <Input
                id="action-owner"
                value={draft.owner}
                onChange={(e) => setDraft({ ...draft, owner: e.target.value })}
                disabled={saving}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="action-sponsor">Sponsor</Label>
              <Input
                id="action-sponsor"
                value={draft.sponsor}
                onChange={(e) =>
                  setDraft({ ...draft, sponsor: e.target.value })
                }
                disabled={saving}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="action-date">Review date</Label>
              <Input
                id="action-date"
                type="date"
                value={draft.review_date}
                onChange={(e) =>
                  setDraft({ ...draft, review_date: e.target.value })
                }
                disabled={saving}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="action-proof">Proof</Label>
            <Input
              id="action-proof"
              value={draft.proof}
              onChange={(e) => setDraft({ ...draft, proof: e.target.value })}
              disabled={saving}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={saving}
              className="gap-1.5 bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? "Saving..." : "Save action"}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={saving}
              onClick={() => {
                setEditing(false);
                setDraft(null);
              }}
              className="border-slate-200 bg-white text-slate-700"
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-3 space-y-3">
          <p className="text-sm font-medium text-slate-900">{action.text}</p>
          <div className="grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3.5 text-xs sm:grid-cols-4">
            <div>
              <span className="text-slate-400">Owner</span>
              <p className="mt-0.5 font-medium text-slate-800">
                {action.owner}
              </p>
            </div>
            <div>
              <span className="text-slate-400">Sponsor</span>
              <p className="mt-0.5 font-medium text-slate-800">
                {action.sponsor}
              </p>
            </div>
            <div>
              <span className="text-slate-400">Review date</span>
              <p className="mt-0.5 font-medium text-slate-800">
                {action.review_date}
              </p>
            </div>
            <div>
              <span className="text-slate-400">Proof</span>
              <p className="mt-0.5 font-medium text-slate-800">
                {action.proof}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export function VersionHistorySection({
  snapshots,
}: {
  snapshots: Profile[];
}) {
  const ordered = [...snapshots].sort((a, b) => a.version - b.version);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">
          Version history
        </h2>
        <span className="text-xs font-medium text-slate-500">
          {ordered.length} {ordered.length === 1 ? "version" : "versions"}
        </span>
      </div>

      {ordered.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">
          No saved versions yet. A version is created once evidence is reviewed.
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {ordered.map((snap) => (
            <div
              key={snap.snapshot_id}
              data-version={snap.version}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      Version {snap.version}
                    </span>
                    <Badge variant="outline" className="capitalize">
                      {snap.result_state}
                    </Badge>
                  </div>
                  <span className="text-xs text-slate-500">
                    {snap.created_at.slice(0, 10)}
                  </span>
                </div>

                {snap.readiness ? (
                  <div className="space-y-2">
                    <StatusBadge status={snap.readiness.status} />
                    <p className="text-xs font-medium text-slate-700">
                      {snap.readiness.critical_met} of{" "}
                      {snap.readiness.critical_total} critical requirements met
                    </p>
                    <p className="text-sm text-slate-700">
                      {snap.readiness.main_reason}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm font-medium text-slate-600">
                    Provisional role, no answer yet
                  </p>
                )}

                {snap.change_reason && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/80 px-3 py-2 text-xs text-slate-700">
                    <span className="font-semibold text-[#0B4FCD]">
                      Change reason:{" "}
                    </span>
                    {snap.change_reason}
                  </div>
                )}
              </div>

              {snap.requirements.length > 0 && (
                <div className="mt-4 space-y-1.5 border-t border-slate-200 pt-3">
                  {snap.requirements.map((req) => (
                    <div
                      key={req.competency_id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-mono font-medium text-slate-700">
                        {req.competency_id}
                      </span>
                      <StatusBadge status={req.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function HrDecisionControls({
  profile,
  role,
  onDecide,
}: {
  profile: Profile;
  role: UserRole;
  onDecide: (
    decision: "approve" | "revise" | "reject" | "defer",
    reason: string
  ) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<string | null>(null);

  if (role !== "hr") return null;

  async function submitDecision(
    decision: "approve" | "revise" | "reject" | "defer"
  ) {
    if (!reason.trim()) {
      setError("A reason is required.");
      return;
    }
    setSubmitting(decision);
    setError(null);
    try {
      await onDecide(decision, reason.trim());
      setReason("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not record decision."
      );
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Private HR panel notes
          </h2>
          <Badge variant="outline">HR only</Badge>
        </div>
        <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-700">
          {profile.panel_notes?.trim()
            ? profile.panel_notes
            : "No private panel notes recorded."}
        </div>
      </div>

      <div className="border-t border-slate-200 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">HR decision</h3>
          <Badge variant="secondary" className="capitalize">
            Current state: {profile.result_state}
          </Badge>
        </div>

        {profile.version === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            Version 0 cannot be approved yet. Decision buttons appear once
            reviewed evidence creates a version.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="hr-decision-reason">
                Decision reason (required)
              </Label>
              <textarea
                id="hr-decision-reason"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Enter the reason for this decision..."
                disabled={submitting !== null}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4FCD] focus:outline-none focus:ring-2 focus:ring-[#0B4FCD]/20"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="flex items-center gap-1.5 text-xs font-medium text-red-700"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{error}</span>
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={submitting !== null}
                onClick={() => submitDecision("approve")}
                className="bg-[#0B4FCD] text-white hover:bg-[#0941AA]"
              >
                {submitting === "approve" ? "Saving..." : "Approve"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={submitting !== null}
                onClick={() => submitDecision("revise")}
                className="border-slate-200 bg-white text-slate-700"
              >
                {submitting === "revise" ? "Saving..." : "Revise"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={submitting !== null}
                onClick={() => submitDecision("reject")}
                className="border-red-200 bg-white text-red-700 hover:bg-red-50"
              >
                {submitting === "reject" ? "Saving..." : "Reject"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={submitting !== null}
                onClick={() => submitDecision("defer")}
                className="border-slate-200 bg-white text-slate-700"
              >
                {submitting === "defer" ? "Saving..." : "Defer"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
