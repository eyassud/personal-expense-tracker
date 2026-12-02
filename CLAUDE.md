# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project state

A freshly scaffolded `create-next-app` project intended to become a personal expense tracker. There's no app logic, data layer, or test setup yet: `src/app/page.tsx` is still the starter page.

## Commands

- `npm run dev` starts the dev server at http://localhost:3000 (Turbopack)
- `npm run build` creates the production build and also type-checks
- `npm run start` serves the production build
- `npm run lint` runs ESLint (flat config: `eslint-config-next` core-web-vitals + typescript)

No test runner is configured.

## Stack and non-obvious setup

- **Next.js 16.5 / React 19.3, App Router under `src/app/`.** Import alias `@/*` → `./src/*`. Per AGENTS.md, check `node_modules/next/dist/docs/` (`app/`, `architecture/`, `index.md`, `llms.txt`) before using Next.js APIs. Don't rely on memory.
- **`next.config.ts` turns on `cacheComponents` and `partialPrefetching`.** With Cache Components, data fetching and caching follow the `"use cache"` / Suspense model instead of older `fetch` cache options or route segment config. Look it up in the bundled docs before writing data-loading code.
- **Typed route helpers:** layouts and pages use global generated types such as `LayoutProps<"/">` (see `src/app/layout.tsx`). They're generated into `.next/types` by `next dev` / `next build`.
- **Tailwind CSS v4 runs through the `@tailwindcss/turbopack` loader**, set in `next.config.ts` under `turbopack.rules`. There's no PostCSS config and no `tailwind.config.*`. Theme tokens live in `src/app/globals.css` via `@import "tailwindcss"` and `@theme inline`, with light and dark colors from CSS variables and `prefers-color-scheme`.
- Fonts are Geist / Geist Mono from `next/font/google`, exposed as `--font-geist-sans` / `--font-geist-mono`.
