import { getUserPreferences } from "@/lib/data/auth";
import { listCategories } from "@/lib/data/categories";
import { getDashboard } from "@/lib/data/dashboard";
import { listRecentExpenses } from "@/lib/data/expenses";
import { currentMonthInTimeZone, formatMonth, todayInTimeZone } from "@/lib/format";
import { dashboardSearchSchema } from "@/lib/validation/dashboard";

import type { CategorySpendRow } from "./dashboard-category-card";
import { DashboardCategoryCard } from "./dashboard-category-card";
import { DashboardEmptyState } from "./dashboard-empty-state";
import { DashboardMonthSwitcher } from "./dashboard-month-switcher";
import { DashboardRecentCard } from "./dashboard-recent-card";
import { DashboardTotalCard } from "./dashboard-total-card";

type SearchParams = PageProps<"/app">["searchParams"];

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
  const categoryRows: CategorySpendRow[] = dashboard.byCategory.map((row) => {
    const category = categoriesById.get(row.categoryId);
    const name = category
      ? `${category.name}${category.isArchived ? " (archived)" : ""}`
      : "Unknown category";
    return {
      categoryId: row.categoryId,
      name,
      total: row.total,
      share: dashboard.totalAmount > 0 ? (row.total / dashboard.totalAmount) * 100 : 0,
    };
  });
  const recentCategoryIds = new Set(recent.map((expense) => expense.categoryId));
  const monthLabel = formatMonth(month, "long");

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
