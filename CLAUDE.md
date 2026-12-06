# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Plan first, code after approval

Don't write, change or delete code, config, dependencies or schemas until the developer has explicitly approved a plan for that change. First propose a plan: goal, architecture, files, and implementation steps, using the template in `docs/AI-workflow.md`. Then wait. Questions, silence, or vague reactions are not approval. If the approved plan turns out to be wrong during implementation, stop and propose the change before going on. The full workflow is in `docs/AI-workflow.md`.

## Project docs come first

Before writing code for a feature, read the relevant files in `docs/` and follow them. Start by listing `docs/` to see what's there; a feature may touch more than one doc.

- `docs/AI-workflow.md`: how AI-assisted work runs here (understand → plan → approval → implement → verify → report). Applies to every task.
- `docs/best-practices.md`: React/Next.js performance and correctness rules, adapted from Vercel's React Best Practices. Read it before writing or reviewing any React component, page, Server Action, route handler, or data-fetching code.
- `docs/routing.md`: App Router structure, the route map, naming conventions, Proxy protection of `/app/*`, overlays as routes, and navigation. Read it before adding or moving any route, layout, `page.tsx`, `route.ts`, or search param.
- `docs/data-mutations.md`: how data changes. Every mutation is a Server Action taking one typed input object validated with Zod: no `FormData`, no client-side writes, no mutating route handlers (NextAuth's `/api/auth/*` is the only exception). Covers action anatomy, the client calling pattern, cache updates (`updateTag`), and the security checklist. Read it before writing any Server Action, form submission, or anything that writes data.
- `docs/data-fetching.md`: how data is read. All reads happen in Server Components through the DAL (`src/lib/data/`): no fetching in Client Components, no route handlers feeding the UI, no Server Actions used as reads. Covers DAL read anatomy (`requireUser()`, `{ _id, userId }`, projections, DTOs), Suspense and waterfalls, passing data to Client Components, URL-driven filters, and `"use cache"` keyed by `userId`. Read it before writing any page, Server Component, or function in `src/lib/data/` that reads data.
- `docs/errors-and-validation.md`: Zod 4 validation (shared schemas, `safeParse`, friendly messages), the Server Action result contract, error logging, and error display (HeroUI `Alert` + `FieldError`, no error toasts, no technical details). Read it before writing any form, Server Action, route handler, `error.tsx`, or input parsing.
- `docs/SECURITY.md`: secrets and environment variables (never hardcode, never commit `.env*`, server-only, validated `env`), secret storage and rotation, keeping data out of the client and logs, database and tooling security, and safe deployment. Read it before touching config, env vars, scripts, logging, dependencies, deployment, or anything that handles secrets.
- `docs/UI.md`: the UI spec. Read it before building or changing any page, component, form or layout.
- `docs/charts.md`: charts with Chart.js 4 via `react-chartjs-2` (the one non-HeroUI visual component): when to chart, data from DAL DTOs, tree-shaken registration and `next/dynamic` `ssr: false` loading, colors from HeroUI tokens via `useChartTheme()` (light/dark), responsive sizing, performance, accessibility and states. Read it before adding or changing any chart.
- `docs/auth.md`: authentication (NextAuth v4, stable; not v5), route protection for `/app/*`, sessions, and per-user data ownership. Read it before touching sign-in/up/out, sessions, any route, server action, route handler, or anything in `src/lib/data/`.

If what you're asked to do conflicts with a doc, point out the conflict and ask which one wins before going ahead. Don't quietly break the doc. When a change makes a doc out of date, update the doc in the same change. When you add a new doc, list it here.

## Project state

A personal expense tracker. MongoDB, schemas and authentication (NextAuth v4 credentials: sign-up, sign-in, sign-out, settings for password change, sign out everywhere and account deletion, plus a Light / System / Dark theme picker in a Preferences card; the app header also has a dark-mode switch (`src/app/app/_components/theme-switch.tsx`)) are in place. Expense CRUD is built on `/app/expenses`: a cursor-paginated list (Table on desktop, day-grouped cards on mobile) with add / edit / delete in dialogs (Modal or Sheet, plus an `AlertDialog` for delete), not routes. The data layer is `src/lib/data/expenses.ts` and the actions are in `src/app/app/expenses/actions.ts`. Category management is built on `/app/expenses/categories` (create, rename, archive, restore, and delete when unused; Active / Archived tabs via `?tab=`, usage counts per category), with the data layer in `src/lib/data/categories.ts` and the actions in `src/app/app/expenses/categories/actions.ts`. The `/app` Overview dashboard is built (month total with change vs last month, spending by category from `monthlySummaries`, two Chart.js charts per `docs/charts.md` (12-month spending trend and this month vs last by category, in `src/components/charts/`), the month's 5 most recent expenses, a `?month=` switcher and a first-run empty state), with the data layer in `src/lib/data/dashboard.ts` (`getDashboard`) and `listRecentExpenses` in `src/lib/data/expenses.ts`. Unit tests cover the auth, validation and logging modules in `src/lib/`; the expense, category-management and dashboard code has no unit tests yet. Search / filters / sorting on the expense list are not built yet.

## Commands

- `npm run dev` starts the dev server at http://localhost:3000 (Turbopack)
- `npm run build` creates the production build and also type-checks
- `npm run start` serves the production build
- `npm run lint` runs ESLint (flat config: `eslint-config-next` core-web-vitals + typescript)
- `npm run db:indexes` syncs MongoDB indexes with the schemas (run once per deploy; `autoIndex` is off in production)
- `npm run db:rebuild-summaries [-- --user <email|id>]` recomputes `monthlySummaries` from `expenses`

Scripts in `scripts/` run through `tsx --conditions=react-server --env-file=.env.local`. The `react-server` condition lets them import `server-only` modules.

- `npm test` runs the unit tests once (Vitest, `vitest.config.mts`). Tests sit next to the code as `*.test.ts` and import from `vitest` explicitly. They never touch the database: models, `connectDB` and Next.js/NextAuth APIs are mocked, and `server-only` is aliased to a stub (`src/test/server-only.ts`).
- `npm run test:coverage` runs the unit tests with V8 coverage of `src/` (components and pages excluded). The report prints in the terminal and is written to `coverage/` (gitignored); open `coverage/index.html` for the details. No thresholds are enforced.

The `unit-test-writer` subagent (`.claude/agents/unit-test-writer.md`) writes and runs unit tests for the current branch's changes. It is manual only: invoke it only when the developer asks for it by name. It returns a test plan first and writes tests only after that plan is approved.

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
- **MongoDB MCP server** (`.mcp.json`, `mongodb-mcp-server` pinned) points at the local `personal-expense-tracker` DB, read-only (`MDB_MCP_READ_ONLY`), with telemetry off. Pass `connectionId: "preconfigured"` to its tools. Use it for reading and debugging data. Don't lift read-only to change data: its writes would skip the `ownedByUser` guard and not update `monthlySummaries`. Change user data through `src/lib/data/` or the scripts.
- Fonts are Geist / Geist Mono from `next/font/google`, exposed as `--font-geist-sans` / `--font-geist-mono`.
