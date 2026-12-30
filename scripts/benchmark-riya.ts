// The second example case, FRS 12.4: O02 Accountability, O07 Decision-making, O12 Reliability. Riya's team leads escalate well, but she decides too late. Then we learn that only Finance could decide.
import { rows } from "../lib/mock-data";
import type { Role } from "../lib/types";
export const riya = {
  user: { id: "u6", tenant_id: "ten_a", tenant_name: "Northfield Services", employee_id: "emp_16", name: "Riya Sen", email: "riya@demo.test", role: "employee" as const },
  role: { id: "role_rol", tenant_id: "ten_a", title: "Regional Operations Lead", function: "Operations", level: "L3", version: 1, status: "approved", rows: rows(["O02", "O07", "O12"], "L3") } as Role,
  employees: [["emp_16", "Riya Sen", "emp_10", "role_stm"], ["emp_23", "Kavya Pillai", "emp_16", "role_lead"], ["emp_24", "Arun Bose", "emp_16", "role_lead"]].map(([id, name, manager_id, role_id]) => ({ id, name, manager_id, role_id, tenant_id: "ten_a", location: "Pune" })),
  opinion: "Riya delivers, but needs to hold her managers accountable.",
  note: "On 6 May Kavya used the escalation rule Riya introduced and warned her before the backup capacity expired. Riya waited past the cut-off that day, and the delivery arrived on time with emergency freight. On 10 July Arun used the same rule and warned her in time. Riya again waited past the cut-off, and emergency freight was used once more.",
  evidence: [
    { event: 1, event_date: "2026-05-06", competency_id: "O02", behaviour_id: "O02-L3-B06", direction: "supporting", excerpt: "On 6 May Kavya used the escalation rule Riya introduced and warned her before the backup capacity expired.", action: "Kavya escalated early using Riya's rule", outcome: "Riya knew before the backup expired", rationale: "The lead acted on the rule without waiting for Riya." },
    { event: 1, event_date: "2026-05-06", competency_id: "O07", behaviour_id: "O07-L3-B03", direction: "contrary", excerpt: "Riya waited past the cut-off that day, and the delivery arrived on time with emergency freight.", action: "Did not choose a substitute before the cut-off", outcome: "On time, but with emergency freight", rationale: "The cheaper option expired before the decision." },
    { event: 2, event_date: "2026-07-10", competency_id: "O02", behaviour_id: "O02-L3-B06", direction: "supporting", excerpt: "On 10 July Arun used the same rule and warned her in time.", action: "Arun escalated early using Riya's rule", outcome: "Riya knew before the backup expired", rationale: "A second lead used the rule on a separate occasion." },
    { event: 2, event_date: "2026-07-10", competency_id: "O07", behaviour_id: "O07-L3-B03", direction: "contrary", excerpt: "Riya again waited past the cut-off, and emergency freight was used once more.", action: "Again did not decide before the cut-off", outcome: "Emergency freight was used again", rationale: "Second separate occasion of the same behaviour." },
  ],
};
