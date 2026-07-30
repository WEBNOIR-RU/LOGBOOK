/** Plan helpers for feature gating and usage limits. */

import type { StorageStats } from "../types";
import type { ApiUsage } from "./api";

export type PlanTier = "FREE" | "START" | "PROFI" | "BUSINESS";

/** Temporarily off while company creation is being redesigned. */
export const TEAM_COMPANY_CREATION_ENABLED = false;

export interface PlanLimits {
  audioHours: number;
  documentsPerFolder: number;
}

const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  FREE: { audioHours: 3, documentsPerFolder: 3 },
  START: { audioHours: 25, documentsPerFolder: 5 },
  PROFI: { audioHours: 1_000_000, documentsPerFolder: 1_000_000 },
  BUSINESS: { audioHours: 1_000_000, documentsPerFolder: 1_000_000 },
};

export function normalizePlanTier(plan: string): PlanTier {
  const value = plan.trim().toUpperCase();
  if (value === "FREE" || value === "PLAN-1") return "FREE";
  if (value === "START" || value === "PLAN-2") return "START";
  if (
    value === "PROFI" ||
    value === "PRO" ||
    value === "OWNER" ||
    value === "PLAN-3" ||
    value === "PLAN-5"
  ) {
    return "PROFI";
  }
  if (value === "BUSINESS" || value === "PLAN-4") return "BUSINESS";
  return "FREE";
}

export function getPlanLimits(plan: string): PlanLimits {
  return PLAN_LIMITS[normalizePlanTier(plan)];
}

export function canCreateTeamCompany(plan: string): boolean {
  if (!TEAM_COMPANY_CREATION_ENABLED) return false;
  const normalized = plan.trim().toUpperCase();
  return (
    normalized === "PROFI" ||
    normalized === "OWNER" ||
    normalized === "BUSINESS" ||
    normalized === "PLAN-3" ||
    normalized === "PLAN-4" ||
    normalized === "PLAN-5"
  );
}

function formatUsageHours(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) return "0";
  if (Number.isInteger(hours)) return String(hours);
  return hours.toFixed(1);
}

/** Build storage widget stats from server usage meters. */
export function buildStorageStatsFromUsage(usage: ApiUsage): StorageStats {
  const usedHours = usage.used_audio_seconds / 3600;
  const limitHours =
    usage.limit_audio_seconds > 0
      ? usage.limit_audio_seconds / 3600
      : getPlanLimits(usage.plan_slug).audioHours;

  return {
    usedHours,
    limitHours,
    objects: usage.document_count,
    usedHoursLabel: formatUsageHours(usedHours),
    limitHoursLabel: formatUsageHours(limitHours),
  };
}

/** Fallback when usage API is unavailable. */
export function buildStorageStats(
  plan: string,
  documentCount: number,
  usedAudioSeconds = 0,
): StorageStats {
  const limits = getPlanLimits(plan);
  const usedHours = usedAudioSeconds / 3600;

  return {
    usedHours,
    limitHours: limits.audioHours,
    objects: documentCount,
    usedHoursLabel: formatUsageHours(usedHours),
    limitHoursLabel: formatUsageHours(limits.audioHours),
  };
}
