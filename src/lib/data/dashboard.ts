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
};

type CategoryTotals = Map<string, { total: number; count: number }> | Record<string, { total: number; count: number }>;

function toCategoryTotals(byCategory: CategoryTotals | undefined): CategoryTotalDTO[] {
  if (!byCategory) return [];
  const entries = byCategory instanceof Map ? [...byCategory.entries()] : Object.entries(byCategory);
  return entries
    .filter(([, value]) => value.count > 0)
    .map(([categoryId, value]) => ({ categoryId, total: value.total, count: value.count }))
    .sort((a, b) => b.total - a.total);
}

/** The current user's summary for `month` ("YYYY-MM") and the month before. */
export const getDashboard = cache(async (month: string): Promise<DashboardDTO> => {
  const { userId } = await requireUser();
  const empty: DashboardDTO = {
    hasExpenses: false,
    totalAmount: 0,
    expenseCount: 0,
    previousTotal: 0,
    byCategory: [],
  };
  if (!monthKey.safeParse(month).success) return empty;

  const previousMonth = shiftMonth(month, -1);
  await connectDB();
  const [summaries, anyExpense] = await Promise.all([
    MonthlySummaryModel.find(
      { userId, month: { $in: [month, previousMonth] } },
      { month: 1, totalAmount: 1, expenseCount: 1, byCategory: 1 },
    ).lean(),
    ExpenseModel.exists({ userId }),
  ]);

  const current = summaries.find((s) => s.month === month);
  const previous = summaries.find((s) => s.month === previousMonth);
  return {
    hasExpenses: anyExpense !== null,
    totalAmount: current?.totalAmount ?? 0,
    expenseCount: current?.expenseCount ?? 0,
    previousTotal: previous?.totalAmount ?? 0,
    byCategory: toCategoryTotals(current?.byCategory as CategoryTotals | undefined),
  };
});
