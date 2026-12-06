import { z } from "zod";

/** "YYYY-MM", as stored in monthlySummaries.month. */
export const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

/**
 * Search params of /app (docs/routing.md §4.3). An invalid month falls back to
 * the default (the current month) instead of failing.
 */
export const dashboardSearchSchema = z.object({
  month: monthKey.optional().catch(undefined),
});
