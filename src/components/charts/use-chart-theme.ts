"use client";

import { useMemo, useSyncExternalStore } from "react";

/**
 * Chart colors and fonts from HeroUI's theme tokens (docs/charts.md §4).
 * Only usable in components loaded with `next/dynamic` + `ssr: false`: it reads the DOM.
 */

export type ChartTheme = {
  /** Main series. */
  accent: string;
  /** Comparison series, axis text. */
  muted: string;
  /** "Other" / remainder. */
  neutral: string;
  gridline: string;
  tooltipBackground: string;
  tooltipText: string;
  tooltipBorder: string;
  /** Borders drawn on top of the card. */
  surface: string;
  fontFamily: string;
};

const TOKENS = {
  accent: "--accent",
  muted: "--muted",
  neutral: "--default",
  gridline: "--separator",
  tooltipBackground: "--overlay",
  tooltipText: "--foreground",
  tooltipBorder: "--border",
  surface: "--surface",
} as const satisfies Record<Exclude<keyof ChartTheme, "fontFamily">, string>;

// Assigned before each token, so an unsupported value is detectable.
const SENTINEL = "#010203";
const FALLBACK = "rgb(128 128 128 / 1)";

/**
 * HeroUI tokens are `oklch()` / `color-mix()`, which Chart.js can't parse. Painting
 * one pixel lets the browser convert any color it supports to plain RGB.
 */
function resolveColor(value: string, ctx: CanvasRenderingContext2D): string {
  ctx.fillStyle = SENTINEL;
  ctx.fillStyle = value;
  if (!value || ctx.fillStyle === SENTINEL) return FALLBACK;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${r} ${g} ${b} / ${(a / 255).toFixed(3)})`;
}

/**
 * The `<html>` class and data-theme, which next-themes changes on a theme switch.
 * Watching the DOM (not `useTheme()`) matters: next-themes re-renders before it
 * applies the new class, so reading tokens on `resolvedTheme` would get the old theme.
 */
function subscribeToThemeAttributes(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme"],
  });
  return () => observer.disconnect();
}

function getThemeAttributes() {
  const root = document.documentElement;
  return `${root.className}|${root.dataset.theme ?? ""}`;
}

function getServerThemeAttributes() {
  return "";
}

export function useChartTheme(): ChartTheme {
  const themeKey = useSyncExternalStore(
    subscribeToThemeAttributes,
    getThemeAttributes,
    getServerThemeAttributes,
  );

  return useMemo(() => {
    void themeKey; // recompute on every theme change
    const ctx = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true });
    const styles = getComputedStyle(document.documentElement);
    const fontFamily = getComputedStyle(document.body).fontFamily;
    const colors = Object.fromEntries(
      Object.entries(TOKENS).map(([key, token]) => [
        key,
        ctx ? resolveColor(styles.getPropertyValue(token).trim(), ctx) : FALLBACK,
      ]),
    ) as Record<keyof typeof TOKENS, string>;
    return { ...colors, fontFamily };
  }, [themeKey]);
}

/** `rgb(r g b / a)` with a new alpha, for ranked or de-emphasized marks. */
export function withAlpha(color: string, alpha: number): string {
  return color.replace(/\/\s*[\d.]+\)$/, `/ ${alpha})`);
}
