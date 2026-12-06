import { Chip } from "@heroui/react";

import type { CategoryDTO } from "@/lib/data/categories";

/** Category chip, plus a text "Archived" chip so color isn't the only signal (UI.md §8). */
export function CategoryChips({ category }: { category: CategoryDTO | undefined }) {
  if (!category) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Chip size="sm" variant="soft">
        {category.name}
      </Chip>
      {category.isArchived ? (
        <Chip size="sm" variant="soft" color="warning">
          Archived
        </Chip>
      ) : null}
    </div>
  );
}
