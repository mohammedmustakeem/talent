// Screens import ONLY this file:  import { api } from "@/lib/api"
// Steps 1 to 9: demo data. From step 12, replace one function at a time with a real call, for example:
//   listEmployees: () => http<Employee[]>("GET", "/employees"),
import * as mock from "./mock-api";
import { aiApi } from "./api-ai";
import {
  ApiError,
  type Action,
  type AiUsage,
  type AuditEvent,
  type Conversation,
  type Correction,
  type DecisionInput,
  type Employee,
  type Home,
  type ImportResult,
  type Interest,
  type NoteInput,
  type Profile,
  type Role,
  type RoleRow,
  type User,
} from "./types";

export async function http<R>(method: string, path: string, body?: unknown): Promise<R> {
  const res = await fetch(`/api/v1${path}`, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error ?? "Something went wrong");
  return data as R;
}

const auth = {
  login: (email: string, password: string) => http<User>("POST", "/auth/login", { email, password }),
  logout: () => http<null>("POST", "/auth/logout"),
  getSession: () => http<User | null>("GET", "/auth/session"),
};

const step12 = {
  listEmployees: () => http<Employee[]>("GET", "/employees"),
  getHome: () => http<Home>("GET", "/home"),
  importCsv: (text: string, dryRun: boolean) =>
    http<ImportResult>("POST", `/org/import?dry_run=${dryRun}`, { text }),
};

const e = encodeURIComponent;
const step13 = {
  listRoles: () => http<Role[]>("GET", "/roles"),
  getRole: (roleId: string) => http<Role>("GET", `/roles/${e(roleId)}`),
  saveRole: (roleId: string, rows: RoleRow[]) =>
    http<Role>("PUT", `/roles/${e(roleId)}`, { rows }),
  approveRole: (roleId: string) =>
    http<Role>("POST", `/roles/${e(roleId)}/approve`),
};

const step14 = {
  saveDraft: (n: NoteInput) =>
    n.id
      ? http<Conversation>("PUT", `/conversations/${e(n.id)}`, n)
      : http<Conversation>("POST", "/conversations", n),
  getConversation: (conversationId: string) =>
    http<Conversation>("GET", `/conversations/${e(conversationId)}`),
};

const step15 = {
  submitCorrection: (employeeId: string, competencyId: string, text: string) =>
    http<Correction>("POST", `/employees/${e(employeeId)}/corrections`, {
      competency_id: competencyId,
      text,
    }),
  decide: (d: DecisionInput) =>
    http<Profile>("POST", "/calibration/decisions", d),
  updateAction: (_employeeId: string, _targetRoleId: string, a: Action) =>
    http<Action>("PUT", `/development/experiments/${e(a.id)}`, a),
  setInterest: (employeeId: string, targetRoleId: string, interest: Interest) =>
    http<Profile>("PUT", `/employees/${e(employeeId)}/interest`, {
      target_role_id: targetRoleId,
      interest,
    }),
};

const step16 = {
  listAudit: () => http<AuditEvent[]>("GET", "/admin/audit"),
  listAiUsage: () => http<AiUsage[]>("GET", "/admin/ai-usage"),
};

export const api = { ...mock, ...auth, ...step12, ...step13, ...step14, ...step15, ...step16, ...aiApi };
