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
import { formatMoney, formatMoneyCompact } from "@/lib/format";

import { useChartTheme } from "./use-chart-theme";

ChartJS.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

/** Longest category label on the axis below `md`; the tooltip shows the full name. */
const MOBILE_LABEL_LENGTH = 12;

export type CategoryCompareRow = {
  categoryId: string;
  name: string;
  /** Whole cents in the selected month. */
  current: number;
  /** Whole cents in the month before. */
  previous: number;
};

type Props = {
  rows: CategoryCompareRow[];
  /** "December". */
  currentLabel: string;
  /** "November". */
  previousLabel: string;
  currency: string;
};

function shorten(label: string, max: number) {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

/** Horizontal bars per category: selected month (accent) vs the month before (muted). */
export function CategoryCompareChart({ rows, currentLabel, previousLabel, currency }: Props) {
  const theme = useChartTheme();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  const data = useMemo<ChartData<"bar">>(
    () => ({
      labels: rows.map((row) => row.name),
      datasets: [
        {
          label: currentLabel,
          data: rows.map((row) => row.current),
          backgroundColor: theme.accent,
          borderRadius: 4,
          maxBarThickness: 16,
        },
        {
          label: previousLabel,
          data: rows.map((row) => row.previous),
          backgroundColor: theme.muted,
          borderRadius: 4,
          maxBarThickness: 16,
        },
      ],
    }),
    [rows, currentLabel, previousLabel, theme],
  );

  const options = useMemo<ChartOptions<"bar">>(
    () => ({
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      animation: reduceMotion ? false : { duration: 300 },
      interaction: { mode: "index", intersect: false, axis: "y" },
      font: { family: theme.fontFamily, size: 12 },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: theme.tooltipBackground,
          titleColor: theme.tooltipText,
          bodyColor: theme.tooltipText,
          borderColor: theme.tooltipBorder,
          borderWidth: 1,
          boxPadding: 4,
          titleFont: { family: theme.fontFamily, size: 12, weight: "bold" },
          bodyFont: { family: theme.fontFamily, size: 12 },
          callbacks: {
            label: (item) => `${item.dataset.label}: ${formatMoney(item.parsed.x ?? 0, currency)}`,
          },
        },
      },
      scales: {
        x: {
          beginAtZero: true,
          grid: { color: theme.gridline },
          border: { display: false },
          ticks: {
            color: theme.muted,
            maxTicksLimit: 4,
            font: { family: theme.fontFamily, size: 12 },
            callback: (value) => formatMoneyCompact(Number(value), currency),
          },
        },
        y: {
          grid: { display: false },
          border: { color: theme.gridline },
          ticks: {
            color: theme.muted,
            font: { family: theme.fontFamily, size: 12 },
            callback: (_value, index) => {
              const name = rows[index]?.name ?? "";
              return isDesktop ? name : shorten(name, MOBILE_LABEL_LENGTH);
            },
          },
        },
      },
    }),
    [theme, currency, isDesktop, reduceMotion, rows],
  );

  return (
    <Bar
      data={data}
      options={options}
      role="img"
      aria-label={`Spending by category, ${currentLabel} compared with ${previousLabel}`}
    />
  );
}
