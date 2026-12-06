import { Skeleton } from "@heroui/react";

import { ExpensesSkeleton } from "./_components/expenses-skeleton";

export default function ExpensesLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-9 w-40 rounded-lg" />
      <ExpensesSkeleton />
    </div>
  );
}
