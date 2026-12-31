// The AI functions for the screens, with the same names and shapes as the demo ones.
// In lib/api.ts:  import { aiApi } from "./api-ai";   export const api = { ...mock, ...aiApi };
import { ApiError } from "./types";
import type * as T from "./types";

async function http<R>(method: string, path: string, data?: unknown): Promise<R> {
  const res = await fetch(`/api/v1${path}`, { method, headers: { "Content-Type": "application/json" }, body: data === undefined ? undefined : JSON.stringify(data) }), out = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, out?.error ?? "Something went wrong");
  return out as R;
}
const e = encodeURIComponent;
export const aiApi = {
  analyzeNote: (conversationId: string) => http<T.Job>("POST", `/conversations/${e(conversationId)}/analyze`),
  getJob: (jobId: string) => http<T.Job>("GET", `/jobs/${e(jobId)}`),
  getEvidence: (conversationId: string) => http<T.EvidenceResponse>("GET", `/conversations/${e(conversationId)}/evidence`),
  answerQuestion: (conversationId: string, questionId: string, answer: string | null) => http<null>("POST", `/conversations/${e(conversationId)}/questions/${e(questionId)}`, { answer }),
  addManualEvidence: (conversationId: string, items: T.ManualEvidence[]) => http<T.EvidenceResponse>("POST", `/conversations/${e(conversationId)}/evidence`, { items }),
  reviewEvidence: (evidenceId: string, input: T.ReviewInput) => http<T.Evidence>("POST", `/evidence/${e(evidenceId)}/review`, input),
  getProfile: (employeeId: string, targetRoleId: string) => http<T.Profile>("GET", `/employees/${e(employeeId)}/profile?target_role_id=${e(targetRoleId)}`),
  getSnapshots: (employeeId: string, targetRoleId: string) => http<T.Profile[]>("GET", `/employees/${e(employeeId)}/snapshots?target_role_id=${e(targetRoleId)}`),
  resolveCorrection: (correctionId: string, accept: boolean, effect?: "no_authority" | "wrong_evidence", decidedBy?: string) => http<T.Correction>("POST", `/corrections/${e(correctionId)}/resolve`, { accept, effect, decided_by: decidedBy }),
  getReport: (employeeId: string, audience: T.Audience, targetRoleId: string | null) => http<T.Report>("GET", `/employees/${e(employeeId)}/report?audience=${audience}${targetRoleId ? `&target_role_id=${e(targetRoleId)}` : ""}`),
  listCompanyRules: () => http<T.CompanyRule[]>("GET", "/company-rules"),
  createCompanyRule: (rule: T.CompanyRuleInput) => http<T.CompanyRule>("POST", "/company-rules", rule),
  setCompanyRule: (ruleId: string, status: "approved" | "retired") => http<T.CompanyRule[]>("PUT", `/company-rules/${e(ruleId)}`, { status }),
  listPrerequisites: (employeeId: string, roleId: string) => http<{ id: string; title: string; state: string }[]>("GET", `/employees/${e(employeeId)}/prerequisites?role_id=${e(roleId)}`),
  setPrerequisite: (employeeId: string, roleId: string, prerequisiteId: string, state: "met" | "not_met" | "unknown") => http<{ id: string; title: string; state: string }[]>("PUT", `/employees/${e(employeeId)}/prerequisites`, { role_id: roleId, prerequisite_id: prerequisiteId, state }),
  proposeRole: (role: { title: string; function: string; level: T.Level }) => http<T.Role>("POST", "/roles/propose", role),
  recheck: (employeeId: string, roleId: string) => http<T.Profile>("POST", `/employees/${e(employeeId)}/recheck`, { role_id: roleId }),
  listBehaviours: (competencyId: string, level: string) => http<{ id: string; text: string }[]>("GET", `/knowledge/behaviours?competency_id=${e(competencyId)}&level=${e(level)}`),
  getCoverage: () => http<T.Coverage>("GET", "/knowledge/coverage"),
  listCompetencies: () => http<{ id: string; title: string }[]>("GET", "/knowledge/competencies"),
  uploadRelease: (master: string, manifest: string) => http<T.KnowledgeRelease[]>("POST", "/knowledge/releases", { master, manifest }),
  listReleases: () => http<T.KnowledgeRelease[]>("GET", "/knowledge/releases"),
  activateRelease: (releaseId: string) => http<T.KnowledgeRelease[]>("POST", `/knowledge/releases/${e(releaseId)}/activate`),
  rollbackRelease: () => http<T.KnowledgeRelease[]>("POST", "/knowledge/rollback"),
};
