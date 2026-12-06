import { Card, Skeleton } from "@heroui/react";

import { ChartSkeleton } from "@/components/charts/chart-skeleton";

/** Matches the Overview grid: total card, 6 meter rows, two chart cards, 5 table rows (docs/UI.md §7.2). */
export function DashboardSkeleton() {
  return (
    <div
      className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
      aria-busy="true"
      aria-label="Loading overview"
    >
      <Card className="lg:col-span-1">
        <Card.Content className="flex flex-col gap-3">
          <Skeleton className="h-5 w-32 rounded-lg" />
          <Skeleton className="h-9 w-40 rounded-lg" />
          <Skeleton className="h-6 w-24 rounded-full" />
          <Skeleton className="h-4 w-20 rounded-lg" />
        </Card.Content>
      </Card>
      <Card className="lg:col-span-2">
        <Card.Content className="flex flex-col gap-4">
          <Skeleton className="h-5 w-44 rounded-lg" />
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-8 w-full rounded-lg" />
          ))}
        </Card.Content>
      </Card>
      <Card className="md:col-span-2 lg:col-span-2">
        <Card.Content className="flex flex-col gap-4">
          <Skeleton className="h-5 w-40 rounded-lg" />
          <ChartSkeleton />
        </Card.Content>
      </Card>
      <Card className="md:col-span-2 lg:col-span-1">
        <Card.Content className="flex flex-col gap-4">
          <Skeleton className="h-5 w-40 rounded-lg" />
          <ChartSkeleton />
        </Card.Content>
      </Card>
      <Card className="md:col-span-2 lg:col-span-3">
        <Card.Content className="flex flex-col gap-2">
          <Skeleton className="h-5 w-40 rounded-lg" />
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full rounded-lg" />
          ))}
        </Card.Content>
      </Card>
    </div>
  );
}
