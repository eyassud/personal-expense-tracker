"use client";

import { Card, Chip, EmptyState, Typography } from "@heroui/react";
import dynamic from "next/dynamic";

import type { CategoryCompareRow } from "@/components/charts/category-compare-chart";
import { CHART_HEIGHT, ChartSkeleton } from "@/components/charts/chart-skeleton";
import { formatMoney } from "@/lib/format";

// Chart.js loads in its own chunk, in the browser only (docs/charts.md §3.3).
const CategoryCompareChart = dynamic(
  () => import("@/components/charts/category-compare-chart").then((m) => m.CategoryCompareChart),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

type Props = {
  /** Top categories of the selected month, then "Other". */
  rows: CategoryCompareRow[];
  /** "December". */
  currentLabel: string;
  /** "November". */
  previousLabel: string;
  currency: string;
};

/** "This month vs last" card: category totals of two months side by side (docs/UI.md §4.2). */
export function DashboardCategoryCompareCard({ rows, currentLabel, previousLabel, currency }: Props) {
  return (
    <Card className="md:col-span-2 lg:col-span-1">
      <Card.Header>
        <Card.Title>
          {currentLabel} vs {previousLabel}
        </Card.Title>
        <Card.Description>Top categories</Card.Description>
      </Card.Header>
      <Card.Content className="flex flex-col gap-3">
        {rows.length === 0 ? (
          <EmptyState className="flex flex-col items-center gap-2 py-8 text-center">
            <Typography.Paragraph>No spending in {currentLabel}.</Typography.Paragraph>
          </EmptyState>
        ) : (
          <>
            {/* Legend in HeroUI; Chart.js's own legend is off (docs/charts.md §5.3). */}
            <ul className="flex flex-wrap gap-2" aria-label="Legend">
              <li>
                <Chip size="sm" variant="primary" color="accent">
                  {currentLabel}
                </Chip>
              </li>
              <li>
                <Chip size="sm" variant="secondary">
                  {previousLabel}
                </Chip>
              </li>
            </ul>
            <div className={`relative w-full ${CHART_HEIGHT}`}>
              <CategoryCompareChart
                rows={rows}
                currentLabel={currentLabel}
                previousLabel={previousLabel}
                currency={currency}
              />
            </div>
            {/* The canvas's text alternative, server-rendered (docs/charts.md §7). */}
            <table className="sr-only">
              <caption>
                Spending by category, {currentLabel} compared with {previousLabel}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">{currentLabel}</th>
                  <th scope="col">{previousLabel}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.categoryId}>
                    <th scope="row">{row.name}</th>
                    <td>{formatMoney(row.current, currency)}</td>
                    <td>{formatMoney(row.previous, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card.Content>
    </Card>
  );
}
