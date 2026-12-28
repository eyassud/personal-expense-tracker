# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Plan first

Follow `docs/ai-workflow.md` for every task. Before writing any code, propose a technical plan, the architecture and the implementation steps, then wait for the user's explicit approval. The original request is not approval.

## Documentation first

Before writing or changing any code, check `docs/` for files relevant to the task, read them in full, and follow them. List the directory each time, since files may be added.

- `docs/ai-workflow.md`: every task that involves code.
- `docs/ui.md`: any UI work (pages, components, forms, styling, UI text).
- `docs/auth.md`: authentication, sessions, new routes, Server Actions or Route Handlers, and anything that reads or writes user data.
- `docs/routing.md`: adding, renaming or moving pages, layouts, Route Handlers or folders in `app/`; `proxy.ts`; links, redirects and URL parameters.
- `docs/errors-and-validation.md`: forms, Zod schemas, anything that accepts input, error messages, error pages and logging.
- `docs/data-mutations.md`: anything that creates, changes or deletes data (Server Actions, writes in `lib/data/`, forms that save).
- `docs/best-practices.md`: any React or Next.js code (components, data fetching, caching, Server Actions, performance). `docs/auth.md` and `docs/ui.md` take priority over it.

If a request or the existing code conflicts with a doc, point out the conflict and ask before deviating. If a change makes a doc out of date, update the doc in the same change.

## Status

Authentication works: sign-up, login, logout, revocable sessions, rate limits and route protection. Signed-in pages share a navbar with an account menu (name, email, log out). `/dashboard` only greets the user; no expense or category features exist yet. Email verification and password reset are not built, and `docs/auth.md` requires them before launch.

## Commands

The project uses npm (`package-lock.json`).

```bash
npm run dev      # dev server at http://localhost:3000
npm run build    # production build
npm run start    # serve the production build
npm test         # unit tests once; `npm test -- lib/auth` for some of them
npm run test:watch  # rerun tests on change
npm run test:coverage  # unit tests with a coverage summary; full report in coverage/index.html
npm run lint     # ESLint over the repo; `npx eslint app/page.tsx` for one file

# Type-check without building. typegen first: it generates global route types
# such as LayoutProps<"/"> (used in app/layout.tsx) into .next/
npx next typegen && npx tsc --noEmit
```

Vitest runs `*.test.ts` files, kept beside the code they test, in a plain Node environment (`vitest.config.mts`). There is no DOM, so hooks and components cannot be tested yet. `MONGODB_URI` is blank in tests: mock the database.

## Architecture

Next.js 16 App Router, React 19, strict TypeScript and Tailwind CSS v4. Routes live in `app/` at the repo root (no `src/`), and `@/*` maps to the repo root.

### Rendering and caching

`next.config.ts` enables `cacheComponents` and `partialPrefetching`, which change how routes must be written:

- Data fetching is dynamic by default. Opt in to caching with the `"use cache"` directive plus `cacheLife` / `cacheTag`, at page, component or function level.
- Each route prerenders a static shell. Uncached or request-time data (`cookies()`, `searchParams`, DB reads) belongs under a `<Suspense>` boundary so it can stream in.
- Do not export the `runtime` route segment config; it is unsupported, even as `"nodejs"`.
- Client navigation hides the previous route with React `<Activity>` rather than unmounting it, so form inputs and open dialogs keep their state on return. Reset state explicitly where that is unwanted.
- `<Link>` prefetches only a per-route App Shell; `prefetch={true}` also resolves params and cached content.

Relevant guides under `node_modules/next/dist/docs/app/`: `getting-started/caching.md`, `guides/migrating-to-cache-components.md`, `guides/preserving-ui-state.md`, `guides/authentication-with-cache-components.md`.

### Database

MongoDB through Mongoose. Copy `.env.example` to `.env.local` and set `AUTH_SECRET`; `MONGODB_URI` defaults to a local MongoDB.

- `await connectToDatabase()` from `lib/db/connect.ts` before any database operation. It is server-only and shares one connection; do not call `mongoose.connect` elsewhere.
- `GET /api/health` pings the database and returns 200 or 503.
- Models are in `lib/db/models/`. Restart the dev server after changing a schema; compiled models are reused across reloads.
- `Category` and `Expense` use the `ownedByUser` plugin: every query must filter by `userId` (so no `findById`), and aggregations must start with a `$match` on a `userId` ObjectId. Avoid `bulkWrite` and raw driver calls, which bypass it. Take `userId` from the verified session, never from user input.
- Before saving an expense, check that its category belongs to the same user.
- Money is an integer in minor units (`amountMinor`), in the user's single currency. Expense dates are midnight UTC.
- Dashboard and monthly totals are aggregated from expenses, not stored.
- Signup (`lib/auth/sign-up.ts`) creates the default categories from `lib/db/default-categories.ts`.

### Styling

Tailwind runs through the `@tailwindcss/turbopack` loader rule in `next.config.ts`, not PostCSS. There is no `tailwind.config.*` or PostCSS config; `app/globals.css` imports Tailwind and the HeroUI theme. `next-themes` (in `app/providers.tsx`) switches dark mode with a class on `<html>`, following the system by default.
