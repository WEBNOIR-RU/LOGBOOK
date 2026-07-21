/** Plan helpers for feature gating and usage limits. */

import type { Document, StorageStats } from "../types";

export type PlanTier = "FREE" | "START" | "PROFI";

export interface PlanLimits {
  audioHours: number;
  meetings: number;
}

const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  FREE: { audioHours: 2, meetings: 2 },
  START: { audioHours: 10, meetings: 10 },
  PROFI: { audioHours: 30, meetings: 30 },
};

export function normalizePlanTier(plan: string): PlanTier {
  const value = plan.trim().toUpperCase();
  if (value === "FREE") return "FREE";
  if (value === "START" || value === "BUSINESS" || value.startsWith("PLAN-")) {
    return "START";
  }
  if (
    value === "PROFI" ||
    value === "PRO" ||
    value === "OWNER" ||
    value === "PLAN-4" ||
    value === "PLAN-5"
  ) {
    return "PROFI";
  }
  return "FREE";
}

export function getPlanLimits(plan: string): PlanLimits {
  return PLAN_LIMITS[normalizePlanTier(plan)];
}

export function canCreateTeamCompany(plan: string): boolean {
  const normalized = plan.trim().toUpperCase();
  return (
    normalized === "PROFI" ||
    normalized === "OWNER" ||
    normalized === "BUSINESS" ||
    normalized.startsWith("PLAN-4")
  );
}

function formatUsageHours(hours: number): string {
  if (Number.isInteger(hours)) return String(hours);
  return hours.toFixed(1);
}

/** Build storage widget stats from plan limits and workspace documents. */
export function buildStorageStats(
  plan: string,
  documents: Document[],
): StorageStats {
  const limits = getPlanLimits(plan);
  const meetings = documents.filter((doc) => doc.hasReport).length;
  const objects = documents.reduce(
    (sum, doc) => sum + 1 + (doc.assetCount ?? 0),
    0,
  );

  return {
    usedHours: 0,
    limitHours: limits.audioHours,
    meetings,
    meetingsLimit: limits.meetings,
    objects,
    usedHoursLabel: formatUsageHours(0),
    limitHoursLabel: formatUsageHours(limits.audioHours),
  };
}
