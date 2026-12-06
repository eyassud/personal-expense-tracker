"use client";

import {
  BarController,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  LinearScale,
  Tooltip,
  type ChartData,
  type ChartOptions,
} from "chart.js";
import { useMemo } from "react";
import { Bar } from "react-chartjs-2";

import { DESKTOP_QUERY, useMediaQuery } from "@/components/use-media-query";
import { formatMoney, formatMoneyCompact, formatMonth } from "@/lib/format";

import { useChartTheme, withAlpha } from "./use-chart-theme";

ChartJS.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

/** Months shown below `md` (docs/charts.md §5.2). */
const MOBILE_MONTHS = 6;

type Props = {
  /** Oldest first, ending at the selected month. `total` is whole cents. */
  months: { month: string; total: number }[];
  currency: string;
};

/** Monthly spending columns; the selected (last) month is full accent, earlier ones lighter. */
export function SpendingTrendChart({ months, currency }: Props) {
  const theme = useChartTheme();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  const shown = useMemo(
    () => (isDesktop ? months : months.slice(-MOBILE_MONTHS)),
    [months, isDesktop],
  );

  const data = useMemo<ChartData<"bar">>(
    () => ({
      labels: shown.map((m) => formatMonth(m.month, "short")),
      datasets: [
        {
          label: "Spent",
          data: shown.map((m) => m.total),
          backgroundColor: shown.map((_, i) =>
            i === shown.length - 1 ? theme.accent : withAlpha(theme.accent, 0.5),
          ),
          hoverBackgroundColor: theme.accent,
          borderRadius: 4,
          maxBarThickness: 40,
        },
      ],
    }),
    [shown, theme],
  );

  const options = useMemo<ChartOptions<"bar">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: reduceMotion ? false : { duration: 300 },
      interaction: { mode: "index", intersect: false },
      font: { family: theme.fontFamily, size: 12 },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: theme.tooltipBackground,
          titleColor: theme.tooltipText,
          bodyColor: theme.tooltipText,
          borderColor: theme.tooltipBorder,
          borderWidth: 1,
          displayColors: false,
          titleFont: { family: theme.fontFamily, size: 12, weight: "bold" },
          bodyFont: { family: theme.fontFamily, size: 12 },
          callbacks: {
            title: (items) => formatMonth(shown[items[0].dataIndex].month, "full"),
            label: (item) => formatMoney(item.parsed.y ?? 0, currency),
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { color: theme.gridline },
          ticks: {
            color: theme.muted,
            autoSkip: true,
            maxRotation: 0,
            font: { family: theme.fontFamily, size: 12 },
          },
        },
        y: {
          beginAtZero: true,
          grid: { color: theme.gridline },
          border: { display: false },
          ticks: {
            color: theme.muted,
            maxTicksLimit: isDesktop ? 6 : 4,
            font: { family: theme.fontFamily, size: 12 },
            callback: (value) => formatMoneyCompact(Number(value), currency),
          },
        },
      },
    }),
    [theme, currency, isDesktop, reduceMotion, shown],
  );

  return (
    <Bar
      data={data}
      options={options}
      role="img"
      aria-label={`Monthly spending, last ${shown.length} months`}
    />
  );
}
