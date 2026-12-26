import { readinessLabel, requirementLabel } from "@/lib/labels";
import type { ReadinessStatus, RequirementStatus } from "@/lib/types";
import { cn } from "cn";

export type StatusValue = ReadinessStatus | RequirementStatus;

type Tone = "green" | "amber" | "grey" | "blue" | "purple";

const TONE_STYLES: Record<Tone, string> = {
  green: "border-emerald-200 bg-emerald-50 text-emerald-700",
  amber: "border-amber-200 bg-amber-50 text-amber-800",
  grey: "border-slate-200 bg-slate-100 text-slate-700",
  blue: "border-blue-200 bg-blue-50 text-[#0B4FCD]",
  purple: "border-purple-200 bg-purple-50 text-purple-700",
};

const ALL_STATUS_LABELS: Record<StatusValue, { text: string; tone: Tone }> = {
  ...readinessLabel,
  ...requirementLabel,
};

interface StatusBadgeProps {
  status: StatusValue;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const entry = ALL_STATUS_LABELS[status];

  return (
    <span
      data-status={status}
      data-tone={entry.tone}
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium leading-tight",
        TONE_STYLES[entry.tone],
        className
      )}
    >
      {entry.text}
    </span>
  );
}
