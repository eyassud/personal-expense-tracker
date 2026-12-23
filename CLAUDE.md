# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Status

Despite the name, no expense-tracking code exists yet: `app/` is still the unmodified `create-next-app` starter page and layout (including the placeholder `metadata`). There is no database, auth, or API layer, and no established pattern for any of them.

## Commands

The project uses npm (`package-lock.json`).

```bash
npm run dev      # dev server at http://localhost:3000
npm run build    # production build
npm run start    # serve the production build
npm run lint     # ESLint over the repo; `npx eslint app/page.tsx` for one file

# Type-check without building. typegen first: it generates global route types
# such as LayoutProps<"/"> (used in app/layout.tsx) into .next/
npx next typegen && npx tsc --noEmit
```

No test runner is configured.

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

### Styling

Tailwind runs through the `@tailwindcss/turbopack` loader rule in `next.config.ts`, not PostCSS. There is no `tailwind.config.*` or PostCSS config; theme tokens are defined in `app/globals.css` with `@theme inline`, backed by CSS variables. Dark mode follows `prefers-color-scheme`.

`body` in `globals.css` sets Arial, so the Geist fonts loaded in `app/layout.tsx` apply only where `font-sans` / `font-mono` is used.
