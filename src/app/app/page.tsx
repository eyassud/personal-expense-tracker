import { Skeleton, Typography } from "@heroui/react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { DashboardMonthSwitcherSection, DashboardSection } from "./_components/dashboard-section";
import { DashboardSkeleton } from "./_components/dashboard-skeleton";

export const metadata: Metadata = { title: "Overview" };

/** The month at a glance (docs/UI.md §4.2). */
export default function OverviewPage({ searchParams }: PageProps<"/app">) {
  // Doesn't await anything: the heading is part of the static shell.
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Typography.Heading level={1}>Overview</Typography.Heading>
        <Suspense fallback={<Skeleton className="h-10 w-60 rounded-lg" />}>
          <DashboardMonthSwitcherSection searchParams={searchParams} />
        </Suspense>
      </div>
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardSection searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
