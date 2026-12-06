import { Skeleton } from "@heroui/react";

import { CategoriesSkeleton } from "./_components/categories-skeleton";

export default function CategoriesLoading() {
  return (
    <div className="flex max-w-3xl flex-col gap-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-9 w-44 rounded-lg" />
      <CategoriesSkeleton />
    </div>
  );
}
