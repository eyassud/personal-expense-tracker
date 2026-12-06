import { Skeleton } from "@heroui/react";

/** Height classes shared by every chart wrapper and its placeholder (docs/charts.md §5.1, §6). */
export const CHART_HEIGHT = "h-56 sm:h-64";

/** Placeholder with the chart's exact size, so nothing moves when the chart loads. */
export function ChartSkeleton() {
  return <Skeleton className={`${CHART_HEIGHT} w-full rounded-lg`} />;
}
