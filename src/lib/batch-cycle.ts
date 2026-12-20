import { addDaysISO, getTodayISO } from "@/lib/utils";

export interface BatchCycle {
  campaign_date: string; // YYYY-MM-DD
  fu1_status: "pending" | "done" | "skipped";
  fu2_status: "pending" | "done";
}

const CYCLE_PREFIX = "__CYCLE__:";

export function parseBatchCycle(description: string | null | undefined): BatchCycle | null {
  if (!description) return null;
  const idx = description.indexOf(CYCLE_PREFIX);
  if (idx === -1) return null;
  try {
    const jsonStr = description.slice(idx + CYCLE_PREFIX.length).trim();
    const parsed = JSON.parse(jsonStr) as BatchCycle;
    if (parsed && parsed.campaign_date) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function serializeBatchCycle(
  existingDescription: string | null | undefined,
  cycle: BatchCycle | null
): string {
  const base = existingDescription
    ? existingDescription.split(CYCLE_PREFIX)[0].trim()
    : "";
  if (!cycle) return base;
  return base ? `${base}\n${CYCLE_PREFIX}${JSON.stringify(cycle)}` : `${CYCLE_PREFIX}${JSON.stringify(cycle)}`;
}

export function getBatchFollowUpState(cycle: BatchCycle | null, today = getTodayISO()) {
  if (!cycle || cycle.fu2_status === "done") {
    return {
      active: false,
      fu1Date: null as string | null,
      fu2Date: null as string | null,
      fu1Due: false,
      fu2Due: false,
      followUpOnlyToday: false,
    };
  }

  const fu1Date = addDaysISO(3, cycle.campaign_date);
  const fu2Date = addDaysISO(7, cycle.campaign_date);
  const fu1Due = cycle.fu1_status === "pending" && today >= fu1Date;
  const fu2Due = cycle.fu2_status === "pending" && today >= fu2Date;

  return {
    active: true,
    fu1Date,
    fu2Date,
    fu1Due,
    fu2Due,
    followUpOnlyToday: fu1Due || fu2Due,
  };
}
