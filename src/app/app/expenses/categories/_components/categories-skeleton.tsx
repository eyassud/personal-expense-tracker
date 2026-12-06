import { Skeleton } from "@heroui/react";

/** Matches the toolbar, the tabs and the first rows of the list (docs/UI.md §7.2). */
export function CategoriesSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading categories">
      <div className="flex justify-end">
        <Skeleton className="h-10 w-40 rounded-lg" />
      </div>
      <Skeleton className="h-10 w-56 rounded-lg" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}
