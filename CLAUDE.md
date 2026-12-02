# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project state

A `create-next-app` project becoming a personal expense tracker. The MongoDB connection and schemas are set up, but there's no auth, app logic, or tests yet: `src/app/page.tsx` is still the starter page.

## Commands

- `npm run dev` starts the dev server at http://localhost:3000 (Turbopack)
- `npm run build` creates the production build and also type-checks
- `npm run start` serves the production build
- `npm run lint` runs ESLint (flat config: `eslint-config-next` core-web-vitals + typescript)
- `npm run db:indexes` syncs MongoDB indexes with the schemas (run once per deploy; `autoIndex` is off in production)
- `npm run db:rebuild-summaries [-- --user <email|id>]` recomputes `monthlySummaries` from `expenses`

Scripts in `scripts/` run through `tsx --conditions=react-server --env-file=.env.local`. The `react-server` condition lets them import `server-only` modules.

No test runner is configured.

## Stack and non-obvious setup

- **Next.js 16.5 / React 19.3, App Router under `src/app/`.** Import alias `@/*` → `./src/*`. Per AGENTS.md, check `node_modules/next/dist/docs/` (`app/`, `architecture/`, `index.md`, `llms.txt`) before using Next.js APIs. Don't rely on memory.
- **`next.config.ts` turns on `cacheComponents` and `partialPrefetching`.** With Cache Components, data fetching and caching follow the `"use cache"` / Suspense model instead of older `fetch` cache options or route segment config. Look it up in the bundled docs before writing data-loading code.
- **Typed route helpers:** layouts and pages use global generated types such as `LayoutProps<"/">` (see `src/app/layout.tsx`). They're generated into `.next/types` by `next dev` / `next build`.
- **Tailwind CSS v4 runs through the `@tailwindcss/turbopack` loader**, set in `next.config.ts` under `turbopack.rules`. There's no PostCSS config and no `tailwind.config.*`. Theme tokens live in `src/app/globals.css` via `@import "tailwindcss"` and `@theme inline`, with light and dark colors from CSS variables and `prefers-color-scheme`.
- **Database: local MongoDB via Mongoose.** `MONGODB_URI` goes in `.env.local` (template in `.env.example`). `connectDB()` in `src/lib/db/connect.ts` is `server-only` and caches the connection on `globalThis` to survive dev hot reloads. Await it before using any model. Schemas go in `src/lib/db/models/`. Data-access functions go in `src/lib/data/`, and pages, actions and route handlers call those instead of importing Mongoose directly. `mongoose` is in Next's default `serverExternalPackages`, so `next.config.ts` needs no change.
- **Schema rules** (`src/lib/db/`):
  - **Ownership guard:** every per-user model uses the `ownedByUser` plugin. Queries must filter on a single top-level `userId`, and aggregates must start with `{ $match: { userId } }`, or they throw. `populate()` into an owned model needs `match: { userId }`. Don't use `bulkWrite` or `Model.collection` for user data; they skip the guard. The one exception is `SessionModel.findByTokenHash()`.
  - **Money:** amounts are whole cents. One currency per user (`users.currency`), never converted.
  - **Dates:** `expenses.date` is UTC midnight of the calendar day. Summary months are `"YYYY-MM"`.
  - **Monthly summaries:** only `src/lib/data/monthly-summaries.ts` writes them. Expense create/edit/delete code must call `recordExpenseCreated/Updated/Deleted` after its write, and `recordExpenseUpdated` needs the expense as it was before the write. There are no transactions (standalone MongoDB); a failed update rebuilds the affected month.
  - **Categories:** hard-delete only when no expense uses one, otherwise set `isArchived`.
  - **Account lifecycle:** `seedDefaultCategories` at signup and `deleteUserAndData` for deletion, both in `src/lib/data/account.ts`.
- Fonts are Geist / Geist Mono from `next/font/google`, exposed as `--font-geist-sans` / `--font-geist-mono`.
