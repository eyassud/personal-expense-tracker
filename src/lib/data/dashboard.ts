import "server-only";

import { cache } from "react";

import { requireUser } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connect";
import { ExpenseModel, MonthlySummaryModel } from "@/lib/db/models";
import { shiftMonth } from "@/lib/format";
import { monthKey } from "@/lib/validation/dashboard";

/**
 * Overview reads for the signed-in user (docs/UI.md §4.2). Totals come from
 * `monthlySummaries`, never from summing expenses (docs/data-fetching.md §3.3).
 */

export type CategoryTotalDTO = {
  categoryId: string;
  /** Whole cents. */
  total: number;
  count: number;
};

/** What the Overview shows for one month. */
export type DashboardDTO = {
  /** Whether the user has any expense at all (first-run empty state). */
  hasExpenses: boolean;
  /** Whole cents spent in the month. */
  totalAmount: number;
  expenseCount: number;
  /** Whole cents spent in the month before. */
  previousTotal: number;
  /** Categories with spending in the month, highest total first. */
  byCategory: CategoryTotalDTO[];
  /** Categories with spending in the month before, highest total first. */
  previousByCategory: CategoryTotalDTO[];
  /** The TREND_MONTHS months ending at `month`, oldest first; 0 when a month has no summary. */
  trend: MonthTotalDTO[];
};

export type MonthTotalDTO = {
  /** "YYYY-MM". */
  month: string;
  /** Whole cents. */
  total: number;
};

/** How many months the spending trend covers, ending at the selected month. */
export const TREND_MONTHS = 12;

type CategoryTotals = Map<string, { total: number; count: number }> | Record<string, { total: number; count: number }>;

function toCategoryTotals(byCategory: CategoryTotals | undefined): CategoryTotalDTO[] {
  if (!byCategory) return [];
  const entries = byCategory instanceof Map ? [...byCategory.entries()] : Object.entries(byCategory);
  return entries
    .filter(([, value]) => value.count > 0)
    .map(([categoryId, value]) => ({ categoryId, total: value.total, count: value.count }))
    .sort((a, b) => b.total - a.total);
}

/**
 * The current user's summary for `month` ("YYYY-MM"), the month before, and
 * the totals of the TREND_MONTHS months ending at `month` (one query).
 */
export const getDashboard = cache(async (month: string): Promise<DashboardDTO> => {
  const { userId } = await requireUser();
  const empty: DashboardDTO = {
    hasExpenses: false,
    totalAmount: 0,
    expenseCount: 0,
    previousTotal: 0,
    byCategory: [],
    previousByCategory: [],
    trend: [],
  };
  if (!monthKey.safeParse(month).success) return empty;

  const previousMonth = shiftMonth(month, -1);
  const trendMonths = Array.from({ length: TREND_MONTHS }, (_, i) =>
    shiftMonth(month, i - (TREND_MONTHS - 1)),
  );
  await connectDB();
  const [summaries, anyExpense] = await Promise.all([
    MonthlySummaryModel.find(
      { userId, month: { $in: trendMonths } },
      { month: 1, totalAmount: 1, expenseCount: 1, byCategory: 1 },
    ).lean(),
    ExpenseModel.exists({ userId }),
  ]);

  const byMonth = new Map(summaries.map((s) => [s.month, s]));
  const current = byMonth.get(month);
  const previous = byMonth.get(previousMonth);
  return {
    hasExpenses: anyExpense !== null,
    totalAmount: current?.totalAmount ?? 0,
    expenseCount: current?.expenseCount ?? 0,
    previousTotal: previous?.totalAmount ?? 0,
    byCategory: toCategoryTotals(current?.byCategory as CategoryTotals | undefined),
    previousByCategory: toCategoryTotals(previous?.byCategory as CategoryTotals | undefined),
    trend: trendMonths.map((key) => ({ month: key, total: byMonth.get(key)?.totalAmount ?? 0 })),
  };
});
