# React and Next.js Best Practices

Performance and correctness rules for this app's React and Next.js code. The source is **Vercel Engineering's _React Best Practices_ v1.0.0 (January 2026)**:
<https://github.com/vercel-labs/agent-skills/blob/main/skills/react-best-practices/AGENTS.md>

The rules, their order, and their impact levels follow that source. Each one is adapted to this stack: Next.js 16.5 App Router with Cache Components and Partial Prefetching, React 19.3, Mongoose / MongoDB, NextAuth v4, and HeroUI v3. Section numbers match the source (e.g. **§3.1**), so you can look up the original reasoning and examples. A few source rules are replaced or not adopted because they conflict with another project doc. §9 lists them with the reason.

**Precedence:** where this doc and `docs/auth.md` or `docs/UI.md` overlap, **auth.md wins on security and UI.md wins on styling**. This doc is about performance and React correctness. Follow `docs/AI-workflow.md` before applying any rule that needs a code or config change.

**Project facts that shape these rules:**
- **React Compiler is not enabled** (`next.config.ts`). So the manual memoization rules (§5.5, §5.6, §5.9, §6.3) **do apply**. Turning the compiler on would be a separate, approved change.
- **Cache Components is on.** Request-time reads (`cookies()`, `headers()`, `requireUser()`) must sit inside `<Suspense>`, and cross-request caching uses `"use cache"`, not hand-rolled caches.
- **Server-first data flow.** Pages are Server Components that call `src/lib/data/`. Mutations are Server Actions. There is no client-side data-fetching layer by default.
- **TypeScript `lib` includes `esnext`, and Node is ≥ 20,** so `toSorted()`, `toReversed()`, `with()`, and `Object.groupBy` are available on the server and in modern browsers.

---

## 1. Eliminating waterfalls (CRITICAL)

Each sequential `await` adds a full round trip to MongoDB. That makes this the highest-impact category.

**§1.5 `Promise.all()` for independent operations.** Data that doesn't depend on other data is fetched in parallel.

```ts
// src/lib/data/dashboard.ts: after requireUser(), these don't depend on each other
const [summary, previousSummary, recent, categories] = await Promise.all([
  getMonthlySummary(userId, month),
  getMonthlySummary(userId, previousMonth),
  getRecentExpenses(userId, 5),
  getCategories(userId),
]);
```

**§1.3 Dependency-based parallelization.** When only *some* work depends on an earlier result, chain that work onto its own promise so the rest isn't held up. Use the no-dependency form from the source (`promise.then(...)` + `Promise.all`). Adding `better-all` needs approval like any other dependency.

**§1.4 Prevent waterfall chains in route handlers and Server Actions.** Start independent work before awaiting the session, then await what depends on it:

```ts
const userPromise = requireUser();
const parsed = createExpenseSchema.safeParse(input);   // validation doesn't need the user
if (!parsed.success) return validationFailed(parsed.error);
const { userId } = await userPromise;
```

The authorization rule still holds: **no data access happens before `requireUser()` has resolved** (auth.md §4.3). Only work that touches no user data may start early.

**§1.2 Defer `await` until needed.** Return early before expensive awaits. Example: validate the id format (`Types.ObjectId.isValid`) before querying, and return `null` for an invalid id with no database call.

**§1.1 Check cheap conditions before async flags.** In `cheap && await expensive` checks, test the synchronous condition first. Example: check the parsed input has changed before re-querying a category for its ownership check.

**§1.6 Strategic Suspense boundaries.** Don't `await` data at the top of a page. Put each data-dependent region in its own async component inside `<Suspense>`, so the shell (header, page title, toolbar) renders immediately. Cache Components requires this for request-time data anyway. Fallbacks are HeroUI `Skeleton` layouts matching the final content (UI.md §7.2), which also covers the source's "avoid layout shift" warning. To share one fetch between sibling components, create the promise once in the parent and unwrap it with `use()` in each child.

Don't split the boundary when the data decides the page's layout (e.g. the first-run empty state on the dashboard replaces the whole grid). Await that once, at the boundary that needs it.

---

## 2. Bundle size (CRITICAL)

**§2.1 Avoid barrel-file imports.** `@heroui/react` and `@gravity-ui/icons` both re-export many modules, and **neither is in Next 16's default `optimizePackageImports` list**. Add both to `experimental.optimizePackageImports` in `next.config.ts` (via an approved plan), then keep normal named imports:

```ts
import { Button, Card } from "@heroui/react";
import { Plus } from "@gravity-ui/icons";
```

If that option can't be used, import HeroUI from its per-component subpaths (`@heroui/react/button`). Never use deep `dist/` paths.

**§2.4 Dynamic imports for heavy components.** Load UI that isn't part of the first view with `next/dynamic`. In this app that means the add/edit expense form (`Modal`/`Sheet` plus `DatePicker`, `NumberField`, `ComboBox`) and the Settings currency/timezone `ComboBox` lists. Use `ssr: false` only for components that can't render on the server.

**§2.6 Preload based on user intent.** Start loading the dynamic expense form on `onHoverStart` / `onFocus` of the **Add expense** button (`void import("./expense-form")`), so it opens instantly on press.

**§2.2 Conditional module loading.** Load large data only when a feature is used. Example: build the full `Intl.supportedValuesOf("timeZone")` option list when the timezone `ComboBox` opens, not on every Settings render.

**§2.3 Defer non-critical third-party libraries.** Analytics, error tracking, and similar scripts load after hydration (`next/dynamic` with `ssr: false`, or `next/script` with `strategy="afterInteractive"`/`"lazyOnload"`). None is installed yet. Any future one needs approval and must fit the CSP in auth.md §7.3.

**§2.5 Prefer statically analyzable paths.** `import()` targets and `fs` paths must be literal or come from an explicit map of `() => import("./literal")` functions. This also keeps output file tracing narrow for `scripts/` and any server file reads.

---

## 3. Server-side performance (HIGH)

**§3.1 Authenticate Server Actions like API routes.** Every Server Action is a public endpoint. Each one authenticates *and* authorizes inside itself, and validates its input with Zod. In this app that means `requireUser()` (directly or through a DAL function), with ownership enforced by `{ _id, userId }` filters. **The source's example takes a `userId` from input and compares it with the session. This app never accepts a `userId` from input at all** (auth.md rule 2). Proxy, layout, and page checks never replace the check inside the action.

**§3.3 Avoid shared module state for request data.** Module scope on the server is shared by every concurrent request. Never store the current user, session, request, or any user's data in a module-level variable. Pass it through props, or use `React.cache()` (§3.9), which is per-request. Allowed module-level state: immutable config, the cached Mongoose connection (`globalThis`, no user data), and intentionally shared caches keyed correctly (§3.4).

**§3.9 Per-request deduplication with `React.cache()`.** Wrap non-`fetch` async work that several components need in the same request: `requireUser()` (already required by auth.md), the current user's profile and currency, and the category list. Arguments are compared with `Object.is`, so **pass primitive arguments** (string ids, `"YYYY-MM"`), never inline objects or `ObjectId` instances.

**§3.4 Cross-request caching.** Adapted: use Next's **`"use cache"`** with `cacheTag`/`cacheLife`/`updateTag` instead of an in-process LRU (see the Next auth-with-cache-components guide and auth.md §5.1). User data is cached only through an unexported function keyed by `userId` and invalidated by the mutating action. **`requireUser()` and anything that authorizes are never cached across requests.**

**§3.6 Minimize serialization at RSC boundaries.** Everything passed to a Client Component is serialized into the HTML and RSC payload. Pass **DTOs with only the fields the component uses**, never Mongoose documents. For example, the header avatar gets `name`, not the user object. This also protects data (auth.md rule 6).

**§3.2 Avoid duplicate serialization in RSC props.** Don't pass both an array and a derived copy (`expenses` and `expenses.toSorted(...)`). Pass one and derive the rest in the client. The exception, as in the source, is a derivation that's expensive or a case where the client doesn't need the original. Example: the dashboard gets the top-6 category rows already computed, not the raw summary.

**§3.7 Parallel data fetching with component composition.** Server Components in one tree run in sequence when a parent awaits before rendering its children. Make sibling regions (dashboard total card, category breakdown, recent expenses) **separate async components** that each fetch their own data, rendered side by side by a page that doesn't await.

**§3.8 Parallel nested data fetching.** When each item needs a follow-up fetch, chain it per item (`ids.map(id => a(id).then(b))`) so one slow item doesn't block the rest. With MongoDB, first prefer **one query** over N (e.g. `$in` on category ids, or an aggregate starting with `{ $match: { userId } }`).

**§3.5 Hoist static I/O to module level.** Static files read on the server (templates, static config, fonts for any future OG images) are read once at module scope as a promise, not on every request. Never hoist anything that varies per user or is sensitive.

**§3.10 Use `after()` for non-blocking operations.** Audit logging (auth.md §7.3: sign-ins, sign-outs, password changes, deletions) and other side effects that the response doesn't depend on run in `after()` from `next/server`. Remember that `after()` runs even when the response fails or redirects, so log the actual outcome. Never use `after()` for work whose failure the user needs to know about, such as `recordExpense*` summary updates (CLAUDE.md).

---

## 4. Client-side data fetching (MEDIUM-HIGH)

This app fetches data on the server (§3) and mutates through Server Actions, so the client normally has nothing to fetch.

**§4.3 SWR for automatic deduplication.** Adapted: **don't add client-side fetching by default.** If a feature really needs client-driven reads (e.g. live search suggestions from a route handler), use SWR rather than `useEffect` + `fetch`. Adding `swr` needs approval. The route handler still authorizes with `getVerifiedUser()` (auth.md §4.4).

**§4.1 Deduplicate global event listeners.** If keyboard shortcuts are added (e.g. "N" for new expense), register **one** document-level listener shared by all subscribers through a module-level registry, not one listener per component.

**§4.2 Passive event listeners.** Any `touchstart`, `touchmove`, or `wheel` listener that doesn't call `preventDefault()` uses `{ passive: true }`. Overlays and gestures come from HeroUI (`Sheet`, `Drawer`), so custom ones should be rare.

**§4.4 Version and minimize `localStorage` data.** The only planned client storage is the theme, which `next-themes` manages. Anything else stored must use a versioned key (`expenseFilters:v1`), hold only the fields needed, be wrapped in `try/catch`, and **never contain tokens, ids of other records, amounts, or personal data**.

---

## 5. Re-render optimization (MEDIUM)

Most interactive components here are forms, tables, and filters built from HeroUI.

**§5.1 Calculate derived state during render.** Don't mirror props or state into other state through an effect. Formatted amounts, totals of visible rows, "has active filters", and the character count for Description are computed in render. To reset a form when the edited expense changes, use `key={expense.id}`, not an effect.

**§5.8 Put interaction logic in event handlers.** Submitting, deleting, showing toasts, and closing overlays happen in the `onPress` / `onSubmit` handler that caused them, never as `useState` flag + `useEffect`.

**§5.4 Don't define components inside components.** Every component (table cells, list rows, menu items) is defined at module level and gets what it needs through props. Symptoms of breaking this: HeroUI inputs lose focus while typing, and overlays re-animate.

**§5.11 Use functional `setState` updates.** Any update based on the previous value uses the updater form (`setSelected(curr => …)`), especially in callbacks passed to HeroUI collections and in async handlers.

**§5.12 Use lazy state initialization.** Expensive initial values use `useState(() => …)`, e.g. building a lookup map, or parsing initial filters from `window.location` in a client-only component.

**§5.2 Defer state reads to the usage point.** Don't subscribe with `useSearchParams()` just to read a value inside a click handler. Read `window.location.search` in the handler. Components that *render* from the URL (the filter toolbar) do subscribe.

**§5.3 Don't wrap simple primitive expressions in `useMemo`.** `const isEmpty = rows.length === 0` needs no memo.

**§5.5 Extract non-primitive default props of memoized components to constants.** `const EMPTY: Expense[] = []`, `const NOOP = () => {}` at module level, so defaults don't break `memo`.

**§5.6 Extract expensive work into memoized components.** Because the compiler is off, move expensive subtrees (a long table body, the category breakdown) into `memo` components, so a parent can return early (loading, empty) before the work happens, and unrelated state changes don't re-render them.

**§5.7 Narrow effect dependencies.** Depend on primitives (`expense.id`, `isMobile`), not whole objects. Compute derived booleans outside the effect.

**§5.9 Split combined hook computations.** Separate independent steps. Filtering expenses (depends on filters) and sorting them (depends on the sort descriptor) are two `useMemo`s, not one. The same goes for unrelated effects.

**§5.10 Subscribe to derived state.** Responsive switches (Table vs card list, Modal vs Sheet, UI.md §5) use a `useMediaQuery("(min-width: 768px)")` boolean, never a live window-width value.

**§5.13 Use transitions for non-urgent updates.** Updates that re-render a lot but aren't urgent (applying filters, switching the dashboard month, changing table sort) go inside `startTransition`, so input stays responsive.

**§5.14 `useDeferredValue` for expensive derived renders.** Typing in the `SearchField` updates the input immediately. The filtered list renders from `useDeferredValue(query)` inside `useMemo`, and the stale result can be shown as pending. (For server-side search, debounce and use a transition instead, per UI.md §4.3.)

**§5.15 Use `useRef` for transient values.** Debounce timers, "has the user edited this form" flags used only in handlers, and previous values that don't affect rendering go in refs, not state.

---

## 6. Rendering performance (MEDIUM)

**§6.11 Use `useTransition` over manual loading states.** Pending UI comes from `useTransition` (or React's form/action pending state), not hand-managed `isLoading` booleans. Wire it to HeroUI's `isPending` on `Button` (UI.md §7.1). Pending state then resets correctly even when the action throws.

**§6.9 Use explicit conditional rendering.** Use a ternary, not `&&`, when the left side can be `0` or `NaN`. This matters a lot here: expense counts, active filter counts in a `Badge`, and amounts are often `0`. `{count > 0 ? <Badge…/> : null}`.

**§6.6 Suppress expected hydration mismatches, sparingly.** Prefer **deterministic formatting** so server and client match: dates with an explicit `timeZone: "UTC"` (expense dates are UTC calendar days) and an explicit locale passed from the server. Use `suppressHydrationWarning` only for values that are meant to differ (e.g. "updated 3 minutes ago"), and on `<html>` for `next-themes` as its docs require. Never use it to hide a real bug.

**§6.5 Prevent hydration mismatch without flickering.** Adapted: theme is the main client-only preference, and **`next-themes` already injects the blocking script** this rule describes (UI.md §2.3). Don't read `localStorage` during render or fix up the UI in an effect after hydration. Any new client-only preference that changes the first paint must use the same blocking-script approach (with the CSP nonce) or be moved to a cookie the server can read.

**§6.7 Use `<Activity>` for show/hide.** For expensive UI that's toggled often and should keep its state (e.g. inactive `Tabs` panels on Categories, or the filters panel), wrap it in `<Activity mode={visible ? "visible" : "hidden"}>` instead of unmounting it.

**§6.8 Use `defer`/`async` on scripts.** Never add raw `<script>` tags. Use `next/script` with a `strategy`, and include the CSP nonce (auth.md §7.3).

**§6.10 Use React DOM resource hints.** Fonts already go through `next/font`, which preloads them. If a third-party origin is added later (error tracking, analytics), call `preconnect()` / `prefetchDNS()` for it in a Server Component.

**§6.3 Hoist static JSX.** With the compiler off, large static elements reused across renders, such as icons inside `EmptyState` content, are defined as module-level constants. Low impact: do it where it's free.

---

## 7. JavaScript performance (LOW-MEDIUM)

Apply these in hot paths (rendering expense lists, building summaries, scripts that process all expenses), not everywhere.

- **§7.2 Build index maps for repeated lookups.** Rendering expenses with category names uses `const categoryById = new Map(categories.map(c => [c.id, c]))`, never `categories.find(...)` per row.
- **§7.13 Use `Set`/`Map` for O(1) membership.** Category filter checks use `new Set(selectedIds)`.
- **§7.14 Use `toSorted()` instead of `sort()`.** Never mutate props, state, or cached arrays. Use `toSorted()`, `toReversed()`, `with()`, and `toSpliced()`.
- **§7.12 Use a loop for min/max instead of sort.** E.g. "largest expense this month", "earliest expense date".
- **§7.6 Combine multiple array iterations** and **§7.11 use `flatMap`** to map and filter in one pass, e.g. computing several totals in a single loop, or grouping by day (`Object.groupBy`) once rather than filtering per group.
- **§7.9 Return early** from validation and lookup functions.
- **§7.8 Check array length first** before expensive comparisons (e.g. "have the selected categories changed?").
- **§7.10 Hoist `RegExp` creation** to module scope, or `useMemo` it for dynamic patterns. **Always escape user input** used in a pattern, both for client highlighting and for any MongoDB `$regex` built from the search box. Beware the mutable `lastIndex` of `/g` regexes.
- **§7.4 Cache repeated function calls** with a module-level `Map`. On the server this cache is shared by every request (§3.3), so use it only for pure functions of non-user inputs (e.g. one `Intl.NumberFormat` instance per locale+currency). Keep it bounded.
- **§7.3 Cache property access in loops** in tight loops only.
- **§7.5 Cache storage API calls** (`localStorage`, `document.cookie`) in memory on the client, and invalidate on the `storage` and `visibilitychange` events.
- **§7.7 Defer non-critical client work with `requestIdleCallback`** (with a `setTimeout` fallback). Example: saving recent searches. Never for work the user is waiting on.
- **§7.1 Avoid layout thrashing.** Don't interleave DOM reads and writes. In practice, don't touch the DOM by hand: HeroUI and React own it.

---

## 8. Advanced patterns (LOW)

**§8.4 `useEffectEvent` for stable callbacks** (stable since React 19.2). Inside effects, read the latest props and callbacks (e.g. an `onSearch` passed to a debounced search) through `useEffectEvent` instead of adding them as dependencies.

**§8.1 Don't put Effect Events in dependency arrays.** The function returned by `useEffectEvent` never goes in a dependency list. Depend on the reactive values only. (This also covers the source's §8.3: use `useEffectEvent` instead of storing handlers in refs.)

**§8.2 Initialize the app once, not per mount.** One-time client setup (if any is ever needed) uses a module-level guard or runs in a module's top level, not `useEffect(() => …, [])`. That effect runs twice in development and again on every remount.

---

## 9. Source rules adapted or not adopted

| Source rule | Decision here | Reason |
|---|---|---|
| §6.1 Animate the SVG wrapper | **Not adopted** | Animation comes from HeroUI components only. No custom animation or CSS (UI.md §1.1). |
| §6.2 CSS `content-visibility` for long lists | **Replaced** by pagination / "Load more" (UI.md §4.3) | Needs custom CSS, which UI.md forbids. Lists are capped at 25 rows per page, so off-screen rendering cost stays small. |
| §6.4 Optimize SVG precision | **Not applicable** | No hand-made SVGs. Icons come from `@gravity-ui/icons`. |
| §6.5 Hand-written theme script | **Handled by `next-themes`** | Same technique, maintained by the library. |
| §3.4 In-process LRU cache | **Replaced** by `"use cache"` | Cache Components provides keyed, taggable, invalidatable caching. A hand-rolled LRU holding user data risks leaks across requests (§3.3). |
| §4.3 / §4.1 SWR | **Only when needed, with approval** | Server-first data flow, so no client fetching by default. |
| §1.3 `better-all` | **Use the dependency-free form** | Avoids a dependency for a pattern `Promise.all` + `.then` covers. |
| §3.1 example accepting `userId` from input | **Stricter** | auth.md: identity comes only from the session. |
| §5.x / §6.3 manual memoization | **Applies** (compiler off) | Revisit if the React Compiler is enabled later. |

---

## 10. Review checklist

Before marking a change done (AI-workflow.md step 5), check the parts that apply:

- [ ] No sequential awaits of independent work. Pages don't await at the top. Data regions are in `<Suspense>` with `Skeleton` fallbacks (§1).
- [ ] No new barrel imports outside the optimized packages. Heavy, non-initial UI is dynamically imported (§2).
- [ ] Every Server Action and route handler authenticates, authorizes, and validates inside itself (§3.1).
- [ ] No request or user data in module-level variables. `React.cache()` is used for per-request reuse with primitive arguments (§3.3, §3.9).
- [ ] Client props are minimal DTOs, with no duplicated derived arrays (§3.2, §3.6).
- [ ] No state mirrored through effects, no event logic in effects, no components defined inside components (§5.1, §5.4, §5.8).
- [ ] No `&&` rendering with numeric left sides (§6.9). Pending UI uses transitions / `isPending` (§6.11).
- [ ] No mutation of props, state, or cached arrays (`toSorted`). Lookups in loops use `Map`/`Set` (§7).
- [ ] `npm run lint` and `npm run build` pass.
