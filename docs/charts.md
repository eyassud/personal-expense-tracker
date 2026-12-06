# Charts and Visualizations

How charts are built in this app. Charts use **Chart.js 4 through `react-chartjs-2`**. This is the one non-HeroUI visual component the UI allows (`docs/UI.md` §1.1). Everything around a chart (the card, title, legend text, empty state, skeleton) is still HeroUI, and the chart's colors come only from HeroUI theme tokens.

> Before writing chart code, read the installed versions' docs: `node_modules/chart.js/` (types in `dist/types`) and `node_modules/react-chartjs-2/`. Chart.js 2/3 options (`scales.xAxes`, `tooltips`, `legend` at the top level) no longer exist. Don't rely on memory. For lazy loading, read `node_modules/next/dist/docs/app/guides/lazy-loading.md`.

Read this together with `docs/UI.md` (layout, states, accessibility), `docs/data-fetching.md` (where chart data comes from) and `docs/best-practices.md` §2 (bundle size).

---

## 1. Ground rules

| Do | Don't |
|---|---|
| Use `react-chartjs-2` components (`Bar`, `Line`, `Doughnut`) with Chart.js 4 | Hand-build charts from `<div>`s or SVG, or add a second chart library |
| Register only the Chart.js parts a chart uses (§3.1) | `import "chart.js/auto"` (pulls in every controller, element and plugin) |
| Put every chart inside a HeroUI `Card` with a `Card.Title` | Render a bare canvas on the page |
| Take colors from HeroUI tokens at runtime (§4) | Hard-code colors (`#3b82f6`, `"red"`) or add a custom palette |
| Get data as a DTO from a Server Component (§2) | Fetch in the chart component, or sum expenses on the client |
| Give every chart a text alternative (§7) | Rely on the canvas alone to carry the information |
| Keep the existing HeroUI view when it does the job better (§1.1) | Replace a `Meter` list with a chart just to have a chart |

### 1.1 When to use a chart

A chart earns its place when it shows a **shape** a list can't: a trend over months, a comparison between months, or a daily pattern within a month. Exact values per category are already well served by the dashboard's `Meter` rows (`docs/UI.md` §4.2), which are accessible and need no JavaScript to draw.

| Question | Chart | Chart.js type |
|---|---|---|
| How has my monthly spending changed? | Columns, one per month (last 6 or 12) | `bar` |
| How does spending build up through the month? | Cumulative line, this month vs last month | `line` |
| Which categories take the most? | Horizontal bars, sorted descending | `bar` with `indexAxis: "y"` |
| What share does each category take? | Prefer the horizontal bars above. A doughnut is allowed only with 5 or fewer slices | `doughnut` |

No pie charts, 3D, radar, or dual axes. One chart answers one question.

---

## 2. Data flow

Charts follow `docs/data-fetching.md` like every other client component:

```
page (Server Component)
  └─ <Suspense fallback={<ChartCardSkeleton />}>
       └─ async section: calls the DAL (src/lib/data/…) → DTO
            └─ <SpendingTrendCard data={dto} currency={…} />   ← "use client", HeroUI Card
                 └─ <SpendingTrendChart … />                   ← next/dynamic, ssr: false
```

- **Reads stay in the DAL.** Chart data comes from `src/lib/data/` functions that `requireUser()` and read `monthlySummaries` (month totals and `byCategory`), never from summing raw expenses. Add a DAL function shaped for the chart (e.g. `getMonthlyTotals(months)`) rather than reshaping big arrays on the client.
- **Pass a small, chart-ready DTO.** Labels, values in whole cents, and ids. No Mongoose documents, no `userId`. Keep the series short: 12 months, 31 days, the top categories plus "Other".
- **The server does the heavy shaping** (sorting, filling missing months with 0, grouping the tail into "Other"). The client only maps the DTO to Chart.js `data` and formats labels.
- **Changing the range is a URL change** (`?month=`, `?range=`), never a client fetch (`data-fetching.md` §5.3). The page re-renders the section on the server and the chart receives new props.
- **Money stays in cents** until display. Convert with `formatMoney(cents, currency)` from `src/lib/format.ts` in tick and tooltip callbacks. Plot `cents / 100` only if a scale needs it, and never round before formatting.

---

## 3. Components and loading

### 3.1 Registering Chart.js (tree-shaking)

Chart.js only ships what is registered. Each chart module registers exactly what it uses, at module scope:

```ts
// src/components/charts/spending-trend-chart.tsx
"use client";

import { BarController, BarElement, CategoryScale, Chart as ChartJS, LinearScale, Tooltip } from "chart.js";
import { Bar } from "react-chartjs-2";

ChartJS.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);
```

`register` is idempotent, so two charts registering the same parts is fine. Don't register `Legend` when the legend is rendered with HeroUI (§5.3), and don't register `Filler`, `Title` or other plugins unless the chart uses them.

### 3.2 Files

```
src/components/charts/
  use-chart-theme.ts           # tokens → Chart.js colors + shared defaults (§4)
  chart-card-skeleton.tsx      # Skeleton sized like a chart card (§6)
  spending-trend-chart.tsx     # one file per chart: registration + <Bar>/<Line>
  …
src/app/app/_components/
  dashboard-trend-card.tsx     # HeroUI Card + text alternative, lazy-loads the chart
```

Chart modules live in `src/components/charts/` and are shared. The `Card` wrapper that places a chart on a page lives next to that page, like the other dashboard cards.

### 3.3 Lazy loading

Chart.js plus `react-chartjs-2` is a large client dependency, and the chart can only be drawn in the browser (it reads theme tokens from the DOM and draws on a canvas). So the card loads the chart with `next/dynamic` and `ssr: false`, with the skeleton as `loading`:

```tsx
// src/app/app/_components/dashboard-trend-card.tsx
"use client";

import dynamic from "next/dynamic";

import { ChartSkeleton } from "@/components/charts/chart-card-skeleton";

const SpendingTrendChart = dynamic(
  () => import("@/components/charts/spending-trend-chart").then((m) => m.SpendingTrendChart),
  { ssr: false, loading: () => <ChartSkeleton /> },
);
```

- `next/dynamic` with `ssr: false` must be called from a **Client Component** (Next's lazy-loading guide). It wraps the chart in its own `<Suspense>`, so don't add another.
- The chart's code then loads in its own chunk, so routes without charts never download Chart.js.
- The `Card`, title and text alternative still render on the server. Only the canvas waits for the browser.
- For a chart that isn't on screen at first (inside a `Disclosure` or a `Tabs` panel), render it only when opened and preload it on intent (`best-practices.md` §2.6): `onHoverStart`/`onFocus` → `void import("@/components/charts/…")`.

---

## 4. Theme and colors

The chart must look like the rest of the app in light and dark mode. HeroUI's built-in themes are used unmodified (`UI.md` §2.3), so charts read the **same CSS variables** HeroUI components use, instead of inventing colors.

### 4.1 Token map

| Chart part | HeroUI token |
|---|---|
| Main series (bars, line) | `--accent` |
| Comparison series (last month, previous period) | `--muted` |
| Category series (ranked) | `--accent`, stepping down in opacity by rank: 100%, 80%, 65%, 50%, 40%, 30% |
| "Other" / remainder | `--default` |
| Increase / decrease markers (only when the meaning is "spent more / spent less") | `--danger` / `--success`, matching the dashboard change `Chip` |
| Axis labels, tick text, legend text | `--muted` |
| Gridlines | `--separator` |
| Tooltip background / text / border | `--overlay` / `--foreground` / `--border` |
| Point and bar borders on top of the card | `--surface` |

Rules:
- **One hue for data.** Categories are told apart by rank, order and labels, not by a rainbow. This keeps the chart inside HeroUI's semantic palette and keeps colors meaningful.
- **Semantic colors keep their meaning.** `--danger` and `--success` are only for spent-more / spent-less. Never use them to tell categories apart.
- **Color is never the only signal** (`UI.md` §8): series are also told apart by labels, line style (comparison line is dashed) or position.

### 4.2 Reading tokens: `useChartTheme()`

HeroUI's tokens are `oklch(…)` values, some built with `color-mix()`. Chart.js parses colors itself for hover states and opacity, and doesn't understand `oklch`. So the hook resolves each token to an `rgb()` string through a 1×1 canvas, which converts any CSS color the browser supports:

The hook lives in `src/components/charts/use-chart-theme.ts`. In outline:

```ts
function resolveColor(value: string, ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = SENTINEL;          // detect values the browser can't parse
  ctx.fillStyle = value;
  if (!value || ctx.fillStyle === SENTINEL) return FALLBACK;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${r} ${g} ${b} / ${(a / 255).toFixed(3)})`;
}

export function useChartTheme(): ChartTheme {
  // The <html> class / data-theme, watched with a MutationObserver.
  const themeKey = useSyncExternalStore(subscribeToThemeAttributes, getThemeAttributes, () => "");
  return useMemo(() => {
    const styles = getComputedStyle(document.documentElement);
    /* resolve every token in §4.1, plus fontFamily from <body> */
  }, [themeKey]);
}
```

- Read tokens from `document.documentElement`, where next-themes sets the `light`/`dark` class (`src/app/providers.tsx`).
- Recompute when the `<html>` `class` or `data-theme` **attribute** changes, so switching theme in Settings (or the OS, with "System") recolors charts at once. Don't key on `useTheme().resolvedTheme`: next-themes re-renders with the new theme *before* its effect swaps the class, so tokens read then are still the old theme's.
- Changing `data`/`options` props makes `react-chartjs-2` update the existing chart, not recreate it.
- The hook runs only in the browser, which is fine because the chart is loaded with `ssr: false` (§3.3).
- For a ranked category ramp or a de-emphasized mark, apply opacity to the resolved accent with `withAlpha(theme.accent, 0.65)`. Don't compute new hues.

### 4.3 Typography

Charts use the app's font and HeroUI's text sizes, so labels match the surrounding card:

- Set `font.family` from `getComputedStyle(document.body).fontFamily` (the hook returns it), so charts follow whatever font `<body>` uses.
- Tick and legend text: 12 px. Tooltip title and body: 12–13 px. No bold except the tooltip title.
- Money in ticks and tooltips goes through `formatMoney` (never a hard-coded `$`). Use compact notation on the value axis (`$1.2K`) via `Intl.NumberFormat` with `notation: "compact"` and the user's currency. Month labels come from `formatMonth` in `src/lib/format.ts`.

---

## 5. Responsive behavior

### 5.1 Sizing

Chart.js sizes the canvas from its **parent element**. The parent decides the size, and the chart fills it:

```tsx
<Card.Content>
  <div className="relative h-56 w-full sm:h-64 lg:h-72">
    <Bar data={data} options={options} />
  </div>
</Card.Content>
```

- Always set `responsive: true` (the default) and `maintainAspectRatio: false`, and give the wrapper a **height** with layout utilities (`h-56 sm:h-64 lg:h-72`) and `relative w-full`. Without a fixed-height parent the chart grows forever or collapses to 0.
- The wrapper is a plain layout `div` with Tailwind layout classes only. This is the one place a non-landmark wrapper `div` is expected (`UI.md` §1.1 still applies: no `style`, no visual classes).
- Never set `width`/`height` props on the chart. They freeze its size.
- The chart must fit at 320 px with no horizontal scroll (`UI.md` §5).

### 5.2 Small screens

Use `useMediaQuery(DESKTOP_QUERY)` from `src/components/use-media-query.ts` to adapt the **options**, not to render a different component:

| Concern | Below `md` | `md` and up |
|---|---|---|
| Months shown in a trend | 6 | 12 |
| Category bars | Horizontal (`indexAxis: "y"`) so long names fit | Horizontal |
| X-axis ticks | `autoSkip: true`, `maxRotation: 0`, short month labels ("Nov") | Same, longer labels allowed |
| Value axis | `maxTicksLimit: 4`, compact money | `maxTicksLimit: 6` |
| Tooltip | `interaction: { mode: "index", intersect: false }` so a tap anywhere in a column works | Same |

Fewer data points on mobile is a **server** decision when it changes the DTO (pass the range from the URL), or a simple `slice` when the DTO already holds them.

### 5.3 Legends

Turn Chart.js's legend off (`plugins.legend.display: false`, and don't register `Legend`). When a chart has more than one series, render the legend in HeroUI under the chart: a `<ul>` of `Chip size="sm" variant="soft"` items with the series name. Single-series charts need no legend: the `Card.Title` names the series.

---

## 6. Performance

- **Bundle:** tree-shaken registration (§3.1) and `ssr: false` lazy loading (§3.3). Check the chunk in `npm run build` output when adding a chart type.
- **Stable inputs:** build `data` and `options` with `useMemo`, keyed on the DTO, the theme from `useChartTheme()` and the breakpoint. A new object every render makes Chart.js diff and redraw for nothing (`best-practices.md` §5).
- **Small series:** the server sends at most what is drawn (12 months, 31 days, top categories + "Other"). Don't send raw expenses for the client to bucket.
- **Animation:** keep it short (`animation.duration: 300`), and turn it off when the user prefers reduced motion (`UI.md` §8):

  ```ts
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  // options.animation = reduceMotion ? false : { duration: 300 };
  ```
- **Device pixel ratio:** leave Chart.js's default (`window.devicePixelRatio`) so charts stay sharp on high-DPI screens.
- **No layout shift:** the `loading` skeleton has the same height classes as the chart wrapper (§5.1), so nothing moves when the chunk arrives.

---

## 7. Accessibility

A canvas is invisible to screen readers and can't be zoomed as text. Every chart has:

- **A name:** `aria-label` on the canvas (`react-chartjs-2` passes extra props to the `<canvas>`) with what the chart shows, and `role="img"`, e.g. `aria-label="Monthly spending, last 6 months"`.
- **A text alternative with the numbers:** a visually hidden table (`<table className="sr-only">`) with the same labels and formatted values, or a short summary line visible to everyone ("Highest: Oct, $1,284.10"). Render it in the card, outside the lazy chart, so it is server-rendered and doesn't wait for Chart.js.
- **No information only in color or only on hover:** important values (this month's total, the change) are also shown as text in the card, as the total card already does.
- **Keyboard:** charts are not interactive controls and must not be focusable traps. Anything the user can do (change range, open a category) is a HeroUI control outside the canvas: the month switcher, `Tabs`, `Link`.
- **Contrast:** tokens from §4.1 meet AA on the card in both themes. Don't lower opacity below 30% for data marks.

---

## 8. States

Each chart card has the same three states as any card (`UI.md` §7, §10):

| State | What renders |
|---|---|
| Loading | The section's `<Suspense>` fallback while the server reads, then the `dynamic` `loading` skeleton while the chunk loads. Both are `Skeleton` blocks sized like the chart wrapper |
| Empty | `EmptyState` inside the card ("No spending in November.") instead of a chart of zeros |
| Error | The route's `error.tsx` handles DAL failures. The chart component itself never shows technical errors |

A series where every value is 0 counts as empty.

---

## 9. Example: monthly trend

```tsx
// src/components/charts/spending-trend-chart.tsx
"use client";

import { BarController, BarElement, CategoryScale, Chart as ChartJS, LinearScale, Tooltip, type ChartOptions } from "chart.js";
import { useMemo } from "react";
import { Bar } from "react-chartjs-2";

import { DESKTOP_QUERY, useMediaQuery } from "@/components/use-media-query";
import { formatMoney, formatMonth } from "@/lib/format";

import { useChartTheme } from "./use-chart-theme";

ChartJS.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

type Props = {
  /** Oldest first. `total` is whole cents. */
  months: { month: string; total: number }[];
  currency: string;
};

export function SpendingTrendChart({ months, currency }: Props) {
  const theme = useChartTheme();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const shown = useMemo(() => (isDesktop ? months : months.slice(-6)), [months, isDesktop]);

  const data = useMemo(
    () => ({
      labels: shown.map((m) => formatMonth(m.month, "short")),
      datasets: [{ data: shown.map((m) => m.total), backgroundColor: theme.accent, borderRadius: 4 }],
    }),
    [shown, theme],
  );

  const options = useMemo<ChartOptions<"bar">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: reduceMotion ? false : { duration: 300 },
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: theme.overlay,
          titleColor: theme.foreground,
          bodyColor: theme.foreground,
          borderColor: theme.border,
          borderWidth: 1,
          callbacks: { label: (item) => formatMoney(item.parsed.y, currency) },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: theme.muted, autoSkip: true, maxRotation: 0 } },
        y: {
          beginAtZero: true,
          grid: { color: theme.separator },
          border: { display: false },
          ticks: { color: theme.muted, maxTicksLimit: isDesktop ? 6 : 4, callback: (v) => theme.compactMoney(Number(v), currency) },
        },
      },
    }),
    [theme, currency, isDesktop, reduceMotion],
  );

  return <Bar data={data} options={options} role="img" aria-label={`Monthly spending, last ${shown.length} months`} />;
}
```

The card that hosts it is a HeroUI `Card` with `Card.Title` "Monthly spending", the sized wrapper from §5.1 around the dynamic chart, and a `sr-only` table of the same months and amounts.

(`theme.compactMoney` is illustrative: put the compact formatter in `src/lib/format.ts` next to `formatMoney`, with one cached `Intl.NumberFormat` per currency, `best-practices.md` §7.4.)

---

## 10. Setup

Installing the libraries is a dependency change, so it needs an approved plan (`docs/AI-workflow.md` §1). Pin exact versions like the other UI dependencies in `package.json`:

```bash
npm i chart.js@<exact> react-chartjs-2@<exact>
```

Check that the `react-chartjs-2` version lists React 19 in its peer dependencies. No `next.config.ts` change is needed. Chart.js uses no `eval` or remote resources, so the CSP in `docs/auth.md` §7.3 is unaffected. Draw on canvas only; don't add HTML-tooltip plugins that inject markup.

---

## 11. Review checklist

- [ ] The chart answers one question a HeroUI list or `Meter` couldn't (§1.1).
- [ ] Data comes from a DAL DTO via a Server Component. No client fetching, no client-side summing of expenses (§2).
- [ ] Only the needed Chart.js parts are registered. No `chart.js/auto` (§3.1).
- [ ] The chart is loaded with `next/dynamic`, `ssr: false`, and a `Skeleton` `loading` of the same height (§3.3, §6).
- [ ] All colors come from `useChartTheme()`. No hex or named colors. Light and dark both checked, and switching theme recolors the chart (§4).
- [ ] `maintainAspectRatio: false` inside a wrapper with a fixed responsive height. Works at 320, 768 and 1280 px with no horizontal scroll (§5).
- [ ] `data` and `options` are memoized. Animation respects reduced motion (§6).
- [ ] The canvas has `role="img"` and an `aria-label`, and the card has a text alternative with the numbers (§7).
- [ ] Loading, empty and error states exist (§8).
- [ ] Money goes through `formatMoney`. No hard-coded currency symbols.
- [ ] `npm run lint` and `npm run build` pass.
