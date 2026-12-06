import { Typography } from "@heroui/react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { ExpensesSection } from "./_components/expenses-section";
import { ExpensesSkeleton } from "./_components/expenses-skeleton";

export const metadata: Metadata = { title: "Expenses" };

/** Expense list with add, edit and delete dialogs (docs/UI.md §4.3–4.5). */
export default function ExpensesPage({ searchParams }: PageProps<"/app/expenses">) {
  // Doesn't await anything: the heading is part of the static shell.
  return (
    <div className="flex flex-col gap-6">
      <Typography.Heading level={1}>Expenses</Typography.Heading>
      <Suspense fallback={<ExpensesSkeleton />}>
        <ExpensesSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
