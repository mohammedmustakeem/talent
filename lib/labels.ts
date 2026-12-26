import type { ReadinessStatus, RequirementStatus } from "./types";
type Tone = "green" | "amber" | "grey" | "blue" | "purple";
export const readinessLabel: Record<ReadinessStatus, { text: string; tone: Tone }> = {
  ready_now: { text: "Ready now (needs human approval)", tone: "green" },
  not_yet_demonstrated: { text: "Not yet demonstrated at the required standard", tone: "amber" },
  cannot_determine: { text: "Cannot determine yet", tone: "grey" },
};
export const requirementLabel: Record<RequirementStatus, { text: string; tone: Tone }> = {
  met: { text: "Met", tone: "green" }, shortfall: { text: "Demonstrated shortfall", tone: "amber" }, insufficient_evidence: { text: "Not enough evidence", tone: "grey" },
  no_opportunity: { text: "No opportunity yet", tone: "blue" }, disputed: { text: "Disputed", tone: "purple" },
};
