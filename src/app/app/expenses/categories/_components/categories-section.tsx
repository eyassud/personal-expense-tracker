import { getUserPreferences } from "@/lib/data/auth";
import { listCategoriesWithUsage } from "@/lib/data/categories";
import { todayInTimeZone } from "@/lib/format";
import { categoriesSearchSchema } from "@/lib/validation/category";

import { CategoriesView } from "./categories-view";

type Props = Pick<PageProps<"/app/expenses/categories">, "searchParams">;

/**
 * Loads the user's categories with usage counts for the current month (in the
 * user's time zone) and hands DTOs to the client view (docs/data-fetching.md §4–5).
 */
export async function CategoriesSection({ searchParams }: Props) {
  const [{ tab }, { timezone }] = await Promise.all([
    searchParams.then((params) => categoriesSearchSchema.parse(params)),
    getUserPreferences(),
  ]);
  const month = todayInTimeZone(timezone).slice(0, 7);
  const categories = await listCategoriesWithUsage(month);

  return <CategoriesView categories={categories} initialTab={tab} />;
}
