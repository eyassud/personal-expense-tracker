import { getUserPreferences } from "@/lib/data/auth";
import { listCategories } from "@/lib/data/categories";
import { getDashboard } from "@/lib/data/dashboard";
import { listRecentExpenses } from "@/lib/data/expenses";
import type { CategoryCompareRow } from "@/components/charts/category-compare-chart";
import { currentMonthInTimeZone, formatMonth, shiftMonth, todayInTimeZone } from "@/lib/format";
import { dashboardSearchSchema } from "@/lib/validation/dashboard";

import type { CategorySpendRow } from "./dashboard-category-card";
import { DashboardCategoryCard } from "./dashboard-category-card";
import { DashboardCategoryCompareCard } from "./dashboard-category-compare-card";
import { DashboardEmptyState } from "./dashboard-empty-state";
import { DashboardMonthSwitcher } from "./dashboard-month-switcher";
import { DashboardRecentCard } from "./dashboard-recent-card";
import { DashboardTotalCard } from "./dashboard-total-card";
import { DashboardTrendCard } from "./dashboard-trend-card";

type SearchParams = PageProps<"/app">["searchParams"];

/** Categories named in the comparison chart; the rest are summed into "Other". */
const COMPARE_TOP_COUNT = 5;

/**
 * The month to show: ?month when valid and not in the future, otherwise the
 * current month in the user's time zone (docs/routing.md §4.3).
 */
async function resolveMonth(searchParams: SearchParams) {
  const [{ month }, { timezone }] = await Promise.all([
    searchParams.then((params) => dashboardSearchSchema.parse(params)),
    getUserPreferences(),
  ]);
  const currentMonth = currentMonthInTimeZone(timezone);
  return { month: month && month <= currentMonth ? month : currentMonth, currentMonth };
}

export async function DashboardMonthSwitcherSection({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { month, currentMonth } = await resolveMonth(searchParams);
  return <DashboardMonthSwitcher month={month} currentMonth={currentMonth} />;
}

/**
 * Loads everything the Overview grid needs in parallel. The first-run check
 * decides the whole layout, so the grid is one boundary (data-fetching.md §4.2).
 */
export async function DashboardSection({ searchParams }: { searchParams: SearchParams }) {
  const { month } = await resolveMonth(searchParams);
  const [dashboard, recent, categories, preferences] = await Promise.all([
    getDashboard(month),
    listRecentExpenses(month),
    listCategories(),
    getUserPreferences(),
  ]);

  if (!dashboard.hasExpenses) return <DashboardEmptyState />;

  const categoriesById = new Map(categories.map((category) => [category.id, category]));
  const categoryName = (categoryId: string) => {
    const category = categoriesById.get(categoryId);
    return category
      ? `${category.name}${category.isArchived ? " (archived)" : ""}`
      : "Unknown category";
  };
  const categoryRows: CategorySpendRow[] = dashboard.byCategory.map((row) => {
    return {
      categoryId: row.categoryId,
      name: categoryName(row.categoryId),
      total: row.total,
      share: dashboard.totalAmount > 0 ? (row.total / dashboard.totalAmount) * 100 : 0,
    };
  });
  const recentCategoryIds = new Set(recent.map((expense) => expense.categoryId));
  const monthLabel = formatMonth(month, "long");
  const compareRows = buildCompareRows(dashboard.byCategory, dashboard.previousByCategory, categoryName);

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <DashboardTotalCard
        month={month}
        totalAmount={dashboard.totalAmount}
        previousTotal={dashboard.previousTotal}
        expenseCount={dashboard.expenseCount}
        currency={preferences.currency}
      />
      <DashboardCategoryCard
        rows={categoryRows}
        currency={preferences.currency}
        monthLabel={monthLabel}
      />
      <DashboardTrendCard trend={dashboard.trend} currency={preferences.currency} />
      <DashboardCategoryCompareCard
        rows={compareRows}
        currentLabel={monthLabel}
        previousLabel={formatMonth(shiftMonth(month, -1), "long")}
        currency={preferences.currency}
      />
      <DashboardRecentCard
        expenses={recent}
        categories={categories.filter((category) => recentCategoryIds.has(category.id))}
        currency={preferences.currency}
        todayYmd={todayInTimeZone(preferences.timezone)}
        monthLabel={monthLabel}
      />
    </div>
  );
}

type CategoryTotal = { categoryId: string; total: number };

/**
 * The selected month's top categories with last month's totals beside them, then
 * one "Other" row for everything else in either month. Empty when nothing was
 * spent in the selected month.
 */
function buildCompareRows(
  current: CategoryTotal[],
  previous: CategoryTotal[],
  categoryName: (categoryId: string) => string,
): CategoryCompareRow[] {
  if (current.length === 0) return [];
  const previousById = new Map(previous.map((row) => [row.categoryId, row.total]));
  const top = current.slice(0, COMPARE_TOP_COUNT);
  const topIds = new Set(top.map((row) => row.categoryId));

  const rows: CategoryCompareRow[] = top.map((row) => ({
    categoryId: row.categoryId,
    name: categoryName(row.categoryId),
    current: row.total,
    previous: previousById.get(row.categoryId) ?? 0,
  }));

  const otherCurrent = current.slice(COMPARE_TOP_COUNT).reduce((sum, row) => sum + row.total, 0);
  const otherPrevious = previous
    .filter((row) => !topIds.has(row.categoryId))
    .reduce((sum, row) => sum + row.total, 0);
  if (otherCurrent > 0 || otherPrevious > 0) {
    rows.push({ categoryId: "other", name: "Other", current: otherCurrent, previous: otherPrevious });
  }
  return rows;
}
