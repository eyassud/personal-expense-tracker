"use client";

import { Card, EmptyState, Typography } from "@heroui/react";
import dynamic from "next/dynamic";

import { CHART_HEIGHT, ChartSkeleton } from "@/components/charts/chart-skeleton";
import type { MonthTotalDTO } from "@/lib/data/dashboard";
import { formatMoney, formatMonth } from "@/lib/format";

// Chart.js loads in its own chunk, in the browser only (docs/charts.md §3.3).
const SpendingTrendChart = dynamic(
  () => import("@/components/charts/spending-trend-chart").then((m) => m.SpendingTrendChart),
  { ssr: false, loading: () => <ChartSkeleton /> },
);

type Props = {
  /** Oldest first, ending at the selected month. */
  trend: MonthTotalDTO[];
  currency: string;
};

/** "Monthly spending" card: the months up to the selected one (docs/UI.md §4.2). */
export function DashboardTrendCard({ trend, currency }: Props) {
  const last = trend.at(-1);
  const throughLabel = last ? formatMonth(last.month, "full") : "";
  const hasSpending = trend.some((m) => m.total > 0);

  return (
    <Card className="md:col-span-2 lg:col-span-2">
      <Card.Header>
        <Card.Title>Monthly spending</Card.Title>
        <Card.Description>Up to {throughLabel}</Card.Description>
      </Card.Header>
      <Card.Content>
        {hasSpending ? (
          <>
            <div className={`relative w-full ${CHART_HEIGHT}`}>
              <SpendingTrendChart months={trend} currency={currency} />
            </div>
            {/* The canvas's text alternative, server-rendered (docs/charts.md §7). */}
            <table className="sr-only">
              <caption>Monthly spending up to {throughLabel}</caption>
              <thead>
                <tr>
                  <th scope="col">Month</th>
                  <th scope="col">Spent</th>
                </tr>
              </thead>
              <tbody>
                {trend.map((m) => (
                  <tr key={m.month}>
                    <th scope="row">{formatMonth(m.month, "full")}</th>
                    <td>{formatMoney(m.total, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <EmptyState className="flex flex-col items-center gap-2 py-8 text-center">
            <Typography.Paragraph>No spending in the 12 months up to {throughLabel}.</Typography.Paragraph>
          </EmptyState>
        )}
      </Card.Content>
    </Card>
  );
}
