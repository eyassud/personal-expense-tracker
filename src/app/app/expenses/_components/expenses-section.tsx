import { getUserPreferences } from "@/lib/data/auth";
import { listCategories } from "@/lib/data/categories";
import { listExpenses } from "@/lib/data/expenses";
import { todayInTimeZone } from "@/lib/format";
import { expensesSearchSchema } from "@/lib/validation/expense";

import { ExpensesView } from "./expenses-view";

type Props = Pick<PageProps<"/app/expenses">, "searchParams">;

/**
 * Loads one page of expenses plus what the dialogs need, in parallel, and
 * hands DTOs to the client view (docs/data-fetching.md §4–5).
 */
export async function ExpensesSection({ searchParams }: Props) {
  const { cursor } = expensesSearchSchema.parse(await searchParams);
  const [page, categories, preferences] = await Promise.all([
    listExpenses({ cursor }),
    listCategories(),
    getUserPreferences(),
  ]);

  return (
    <ExpensesView
      page={page}
      isFirstPage={!cursor}
      categories={categories}
      preferences={preferences}
      todayYmd={todayInTimeZone(preferences.timezone)}
    />
  );
}
