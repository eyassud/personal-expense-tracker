import { Typography } from "@heroui/react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { CategoriesSection } from "./_components/categories-section";
import { CategoriesSkeleton } from "./_components/categories-skeleton";

export const metadata: Metadata = { title: "Categories" };

/** Manage categories: create, rename, archive, restore, delete (docs/UI.md §4.6). */
export default function CategoriesPage({ searchParams }: PageProps<"/app/expenses/categories">) {
  // Doesn't await anything: the heading is part of the static shell.
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Typography.Heading level={1}>Categories</Typography.Heading>
      <Suspense fallback={<CategoriesSkeleton />}>
        <CategoriesSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
