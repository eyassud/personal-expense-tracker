# React and Next.js best practices

How to keep this app fast and correct. Every rule comes from Vercel's [React Best Practices](https://github.com/vercel-labs/agent-skills/blob/18e8440f8e9eebe072fe1617bf19af957e942a97/skills/react-best-practices/REFERENCE.md) (version 1.0.0, read at commit `18e8440`), adapted to this project: Next.js 16 with Cache Components, React 19, MongoDB.

- Numbers such as **[1.5]** are the source's rule numbers. All 70 rules are covered.
- **Here:** marks an adaptation to this project. It is not in the source. Section 9 lists where the two disagree.
- `docs/auth.md` and `docs/ui.md` win over this file. A speed-up never justifies skipping a check in `docs/auth.md`.
- Examples use the `lib/data/` layer from `docs/auth.md`. Most of those functions, and HeroUI and `zod`, do not exist in the project yet.

## 1. Priorities

Work from the top. A removed waterfall saves more than any number of `useMemo` calls.

| Order | Area | Impact | Section |
| --- | --- | --- | --- |
| 1 | Eliminating waterfalls | Critical | 2 |
| 2 | Bundle size | Critical | 3 |
| 3 | Server-side performance and safety | High | 4 |
| 4 | Client-side data | Medium-high | 5 |
| 5 | Re-renders | Medium | 6 |
| 6 | Rendering | Medium | 7 |
| 7 | JavaScript and advanced patterns | Low-medium | 8 |

## 2. Eliminate waterfalls

Each `await` that follows another adds a full round trip.

### Run independent work together [1.5]

```ts
// Wrong: the second query waits for the first.
const total = await getMonthTotal(from, to);
const recent = await getRecentExpenses(5);

// Right
const [total, recent] = await Promise.all([
  getMonthTotal(from, to),
  getRecentExpenses(5),
]);
```

### Start dependent work as soon as its input is ready [1.3, 3.8]

Chain the dependent call to its own input, so it does not wait for unrelated work:

```ts
const profilePromise = getProfile();

const [profile, categories, rates] = await Promise.all([
  profilePromise,
  getCategories(),
  profilePromise.then((profile) => getRates(profile.currency)),
]);
```

For lists, chain inside each item so one slow item does not hold up the rest: `ids.map((id) => getA(id).then(getB))`, not two `Promise.all` calls in a row.

**Here:** the source also suggests the `better-all` package. Plain promises are enough; do not add it. For per-item database lookups, prefer one query for all the items.

### In Route Handlers and Server Actions, start early and await late [1.4]

Start work that does not depend on the user alongside the session check, then await both.

**Here:** only do this with data that is not private. Never start a user-data read or any write before the session check has passed. If the handler can return early, handle the pending promise's rejection too.

### Await only where the value is needed [1.1, 1.2]

- Move an `await` into the branch that uses it.
- Test cheap, synchronous conditions before awaiting a flag or query: `if (isOpen && (await getFlag()))`, not the other way round.

**Here:** the session check still comes first. After it, do cheap checks such as `Types.ObjectId.isValid(id)` before connecting to the database, as `getExpense` in `docs/auth.md` does.

### Stream with Suspense [1.6, 3.7]

An `await` at the top of a page delays everything below it, including child components that fetch. Fetch in sibling components instead, so they load in parallel and the shell shows immediately:

```tsx
import { Suspense } from "react";

export default function DashboardPage() {
  return (
    <>
      <PageHeading />
      <Suspense fallback={<SummarySkeleton />}>
        <Summary />
      </Suspense>
      <Suspense fallback={<RecentExpensesSkeleton />}>
        <RecentExpenses />
      </Suspense>
    </>
  );
}

async function RecentExpenses() {
  const expenses = await getRecentExpenses(5);
  return <ExpenseList expenses={expenses} />;
}
```

- If two components need the same data, start it once in the parent without awaiting it, pass the promise to both, and read it with `use(promise)` inside a boundary.
- Streaming can shift the layout. Make the fallback match the final size, as `docs/ui.md` requires.

**Here:** the source treats a boundary as optional for small, fast queries. With `cacheComponents` it is required around session reads and uncached data, or the build fails.

## 3. Keep the bundle small

| Rule | Do |
| --- | --- |
| Barrel files [2.1] | Do not create `index.ts` files that re-export a folder. Import from the file itself: `@/lib/data/expenses`. |
| Large libraries [2.1] | Keep normal named imports for packages Next.js already optimises. See the note below for others. |
| Heavy components [2.4] | Load with `next/dynamic` when they are not needed on first render. |
| Large data or modules [2.2] | `import()` them when the feature is activated, and handle a failed load. |
| Third-party scripts [2.3] | Load analytics and error tracking after hydration. |
| Import and file paths [2.5] | Keep them literal, so the bundler does not have to include every possible match. |
| Likely next step [2.6] | Start the `import()` when the user hovers or focuses the trigger. Never depend on hover alone. |

A component that only appears after an interaction:

```tsx
"use client";

import dynamic from "next/dynamic";

const loadExpenseForm = () => import("./expense-form");

const ExpenseForm = dynamic(() =>
  loadExpenseForm().then((module) => module.ExpenseForm),
);

// Call from the trigger's hover and focus handlers.
export const preloadExpenseForm = () => void loadExpenseForm();
```

Choosing between modules:

```ts
// Wrong: the path is hidden in a variable.
const page = await import(paths[name]);

// Right: each import is literal.
const PAGES = {
  profile: () => import("./profile"),
  currency: () => import("./currency"),
} as const;
const page = await PAGES[name]();
```

**Here:**

- `@heroui/react` and `@gravity-ui/icons` are not on Next.js's list of packages optimised by default. Once they are installed, check their cost with `npx next analyze`. If they are a problem, the setting is `experimental.optimizePackageImports`.
- `ssr: false` works only inside a `"use client"` file. The source shows it in a root layout, which is an error in this version of Next.js. Put the `dynamic()` call in a small client component and render that from the layout. Components that first render after an interaction do not need `ssr: false`.

## 4. Server

### Treat every Server Action as a public endpoint [3.1]

Anyone can call an action directly, so the proxy, layouts and pages do not protect it. Check the user, validate the input, check ownership, then write:

```ts
"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { requireUserId } from "@/lib/auth/current-user";
import { deleteExpense } from "@/lib/data/expenses";

const inputSchema = z.object({ id: z.string().regex(/^[0-9a-f]{24}$/i) });

export async function removeExpense(input: unknown) {
  const userId = await requireUserId();

  const parsed = inputSchema.safeParse(input);
  // deleteExpense filters by the session's userId as well as the id.
  if (!parsed.success || !(await deleteExpense(parsed.data.id))) {
    return { error: "This expense no longer exists. Refresh the page." };
  }

  updateTag(`expenses:${userId}`);
  return { error: null };
}
```

**Here:** the source's examples accept a `userId` argument and compare it with the session. Do not accept one at all (`docs/auth.md`, rule 3). The source also validates before authenticating; here `requireUserId()` is the first line.

### Never keep request data in module variables [3.3]

One server process handles many requests at once. A module-level `let currentUser` can show one person's data to another. Pass data through props and arguments.

Module scope is safe for fixed configuration, correctly keyed shared caches, and process-wide singletons with no user data, such as the connection in `lib/db/connect.ts`.

### Send the client only what it uses [3.6, 3.2]

Everything passed from a server component to a client component is serialised into the page.

```tsx
// Wrong: sends every field, including ones the user should not see.
<ProfileForm user={user} />

// Right
<ProfileForm name={user.name} />
```

- Do not send the same data twice. `<List items={items} sorted={items.toSorted()} />` sends the array twice; sort in the client. The exception is when the derived data is expensive to compute or the client does not need the original.

**Here:** this is a security rule as well. Functions in `lib/data/` return plain objects with named fields, never Mongoose documents.

### Deduplicate within a request [3.9]

Wrap repeated database reads and session checks in React's `cache()`, as `getUserId` does in `docs/auth.md`. `fetch` calls in a render are already deduplicated.

Arguments are compared by identity, so pass strings and numbers. A new object or `Date` on each call never matches:

```ts
import { cache } from "react";

export const getMonthSummary = cache(async (month: string) => {
  // ...
});

getMonthSummary("2026-12"); // Runs the query
getMonthSummary("2026-12"); // Reuses the result
```

### Cache across requests [3.4]

React's `cache()` lasts for one request. For data reused across requests, the source uses the `lru-cache` package.

**Here:** use Next.js's `"use cache"` instead. It is built in, and it can be invalidated by tag. Follow the caching rules in `docs/auth.md`: `userId` is an argument, the cached function is not exported, and session checks are never cached.

```ts
async function cachedMonthTotal(userId: string, from: Date, to: Date) {
  "use cache";
  cacheLife("minutes");
  cacheTag(`expenses:${userId}`);

  await connectToDatabase();
  const [result] = await Expense.aggregate<{ total: number }>([
    {
      $match: {
        userId: new Types.ObjectId(userId),
        date: { $gte: from, $lt: to },
      },
    },
    { $group: { _id: null, total: { $sum: "$amountMinor" } } },
  ]);
  return result?.total ?? 0;
}

export async function getMonthTotal(from: Date, to: Date) {
  const userId = await requireUserId();
  return cachedMonthTotal(userId.toString(), from, to);
}
```

- Every action that changes the data calls `updateTag` with the same tag, so users see their own changes at once.
- Entries are held in memory by default. On serverless hosting they often do not survive between requests, so measure before relying on them.
- Cache only when a query is shown to be slow. An uncached query under `<Suspense>` is the default.

### Load static files once [3.5]

Read fonts, logos and templates that never change at module level, not inside the handler. Do not do this for files that vary by user, change at runtime, are very large, or are sensitive.

### Do non-essential work after the response [3.10]

Use `after()` from `next/server` for logging and analytics, so the user does not wait for them. It runs even if the response fails or redirects.

**Here:**

- `after()` is best-effort and is not retried. Anything that must happen, such as saving data, is awaited before responding.
- Call `updateTag` in the action itself, not in `after()`, so the response contains fresh data.
- In a server component, read `cookies()` or `headers()` before `after()`, not inside it.
- The source's example logs a session cookie. Never do that (`docs/auth.md`, section 7).

## 5. Client-side data

**Here:** fetch in server components and change data with Server Actions. Most screens then need no client-side fetching.

| Rule | Do |
| --- | --- |
| Fetching [4.3] | Never fetch in `useEffect` with `useState`; it has no deduplication or caching. The source recommends SWR. It is not installed, so propose it when a screen really needs client-side fetching. |
| Global listeners [4.1] | Share one `window` or `document` listener between instances instead of adding one per component. The source does this with `useSWRSubscription`. |
| Scroll, touch and wheel listeners [4.2] | Pass `{ passive: true }`, unless the listener calls `preventDefault()`. |
| `localStorage` [4.4] | Put a version in the key (`filters:v1`), store only the fields needed, and wrap reads and writes in `try`/`catch`, because both can throw. |

**Here:** never put expenses, tokens or personal details in `localStorage`. Filters belong in the URL (`docs/ui.md`), and `next-themes` stores the theme.

## 6. Avoid unnecessary re-renders

### Correctness first

These prevent bugs as well as wasted work.

| Rule | Do |
| --- | --- |
| Derived values [5.1] | Compute them during render. Do not copy props or state into other state with an effect. |
| User actions [5.8] | Run the side effect in the event handler, not in an effect that watches a `submitted` flag. |
| Nested components [5.4] | Never define a component inside another. It remounts on every render, so inputs lose focus and state is lost. |
| Updates based on current state [5.11] | Use the function form: `setItems((current) => [...current, item])`. |

```tsx
// Wrong: extra state, an extra render, and a moment when they disagree.
const [total, setTotal] = useState(0);
useEffect(() => setTotal(sum(items)), [items]);

// Right
const total = sum(items);
```

### Then performance

| Rule | Do |
| --- | --- |
| Expensive initial state [5.12] | Pass a function: `useState(() => buildIndex(items))`. |
| Values used only in a handler [5.2] | Read them there, for example from `window.location.search`, instead of subscribing with `useSearchParams()`. |
| Continuous values [5.10] | Subscribe to the result you need (`isMobile`), not the changing value (`width`). |
| Effect dependencies [5.7] | Depend on `user.id`, not `user`. |
| Unrelated work in one hook [5.9] | Split it, so a change to one input does not redo the other. |
| Simple expressions [5.3] | Do not wrap them in `useMemo`; the hook costs more than the expression. |
| Expensive subtrees [5.6] | Move them into a `memo()` component, so the parent can return early without computing them. |
| Defaults on `memo()` components [5.5] | Move `[]`, `{}` and `() => {}` defaults to module constants. A new one on every render defeats `memo()`. |
| Frequent, non-urgent updates [5.13] | Wrap them in `startTransition`. |
| Typing that triggers heavy rendering [5.14] | Use `useDeferredValue`, and `useMemo` keyed on the deferred value. |
| Fast-changing values not shown on screen [5.15] | Keep them in `useRef`. |

**Here:**

- The React Compiler is not enabled, so `memo()` and `useMemo()` still matter. If it is enabled later, most manual memoisation becomes unnecessary; the correctness rules still apply.
- Do not read `localStorage` in a `useState` initialiser, as the source does in 5.12. Client components also render on the server, where it does not exist.
- Use Tailwind breakpoints for responsive layout, not JavaScript width checks.

## 7. Rendering

### Pending states [6.11]

Use `useTransition` instead of your own `isLoading` state. It resets even if the work throws. Changing a filter, which `docs/ui.md` keeps in the URL:

```tsx
"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function useCategoryFilter() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function setCategory(categoryId: string) {
    // Read on demand, so this does not re-render on every URL change [5.2].
    const params = new URLSearchParams(window.location.search);
    params.set("category", categoryId);
    params.delete("page");
    startTransition(() => router.replace(`/expenses?${params}`));
  }

  return { isPending, setCategory };
}
```

**Here:** if a transition awaits something and then sets state, wrap that later `setState` in `startTransition` again. A newer transition does not cancel an older request either, so guard against late responses.

### Conditional rendering [6.9]

`{count && <Badge />}` shows a `0` when the count is zero. Use a comparison and a ternary:

```tsx
{count > 0 ? <Badge count={count} /> : null}
```

### Hydration [6.5, 6.6]

- The first client render must match the server's HTML. Do not read `localStorage`, `window` or the user's time zone during render.
- For a value only the browser knows, setting it in an effect causes a flash. The source's fix is a small inline script that runs before the first paint.
- Use `suppressHydrationWarning` only on the one element with a known, unavoidable difference. Never use it to hide a bug.

**Here:**

- `next-themes` already includes the inline script for the theme, so do not write one. It is also why `<html>` has `suppressHydrationWarning`.
- Format dates and money with the fixed `en-US` locale and `timeZone: "UTC"`. Server and browser then agree and nothing needs suppressing.
- `new Date()`, `Date.now()` and `Math.random()` during render can fail the build with Cache Components, so the source's timestamp example does not work as written. Read the time in an event handler, or in a server component after `await io()` (from `next/cache`) under `<Suspense>`.

### Other rules

| Rule | Do | Here |
| --- | --- | --- |
| Show and hide [6.7] | Use `<Activity>` for expensive components that toggle often, to keep their state. | Next.js already does this for routes. Close modals, drawers and menus on leave, and clear passwords. |
| Scripts [6.8] | Never add a blocking `<script>`. Use `next/script`. | `beforeInteractive` is allowed only in the root layout. Keep it for critical scripts. |
| Resource hints [6.10] | Use `preconnect`, `prefetchDNS` and `preload` from `react-dom` for critical resources and other origins. | `next/font` preloads fonts and `<Link>` prefetches routes. Do not repeat either by hand. |
| Long lists [6.2] | `content-visibility: auto` skips off-screen rows. | Not needed: `docs/ui.md` paginates lists and forbids custom CSS. |
| Static JSX [6.3] | Move large, unchanging elements, especially SVGs, to module constants. | |
| SVG animation [6.1] | Animate a wrapper `<div>`, not the `<svg>`. | HeroUI provides loading animations. |
| SVG size [6.4] | Reduce coordinate precision, for example with SVGO. | Applies to files in `public/` only. |

## 8. JavaScript and advanced patterns

Correctness rules apply everywhere. Apply the rest in code that runs often or over large lists; elsewhere, prefer the clearer version.

**Here:** filter, sort, total and paginate in MongoDB, not in JavaScript. The indexes on `Expense` exist for this.

| Rule | Do |
| --- | --- |
| Sorting [7.14] | **Correctness.** Use `toSorted()`, `toReversed()`, `toSpliced()` and `with()`. `sort()` changes props and state in place. |
| Regular expressions [7.10] | Create them at module level, or with `useMemo` if they depend on props. **Correctness:** escape user input, and remember that `/g` expressions keep state between `test()` calls. |
| Repeated lookups [7.2, 7.13] | Build a `Map` or `Set` once instead of calling `find()` or `includes()` in a loop. |
| Early exit [7.9, 7.8] | Return as soon as the answer is known. Compare array lengths before comparing contents. |
| Several passes [7.6, 7.11] | Combine them into one loop, or use `flatMap()` in place of `map().filter(Boolean)`. |
| Smallest or largest [7.12] | Use one loop, not a sort. `Math.max(...items)` can throw on very large arrays. |
| Repeated calls [7.4] | Cache pure results in a module-level `Map`. |
| Storage reads [7.5] | Cache `localStorage` reads in memory, and clear the cache on the `storage` event and when the tab becomes visible. |
| Property access [7.3] | Read deep properties once before a hot loop. |
| Layout reads [7.1] | Do not alternate style writes with reads such as `offsetWidth`. Group them, or toggle a class. |
| Background work [7.7] | Use `requestIdleCallback` with a `setTimeout` fallback, and a `timeout` if the work must run. Never for feedback the user is waiting for. |

Matching categories to expenses:

```ts
const categoryById = new Map(
  categories.map((category) => [category.id, category]),
);
const rows = expenses.map((expense) => ({
  ...expense,
  category: categoryById.get(expense.categoryId),
}));
```

**Here:** module-level caches [7.4] on the server are shared by all users and never shrink on their own. Use them only for a small, fixed set of inputs that are not user data. The source also caches whether someone is logged in by reading `document.cookie`; the session cookie here is `HttpOnly`, so ask the server.

### Effects that call the latest callback [8.1, 8.3, 8.4]

`useEffectEvent` lets an effect call the newest version of a function without running again when it changes. Never list the returned function as a dependency:

```tsx
const onSearchEvent = useEffectEvent(onSearch);

useEffect(() => {
  const timeout = setTimeout(() => onSearchEvent(query), 300);
  return () => clearTimeout(timeout);
}, [query]);
```

### One-time setup [8.2]

An effect with `[]` can run more than once. Guard app-wide setup with a module-level flag (`let didInit = false`).

**Here:** Next.js re-runs effects each time a hidden route is shown again, so this happens in production, not only in development.

## 9. Where this differs from the source

| Source | This project | Why |
| --- | --- | --- |
| Actions accept `userId` and compare it [3.1] | Actions never accept `userId` | `docs/auth.md`, rule 3 |
| Validate, then authenticate [3.1] | Authenticate first | `docs/auth.md`, section 5 |
| `lru-cache` [3.4] | `"use cache"` with tags | Built in; can be invalidated by tag |
| `better-all` [1.3] | Plain promises | Avoids a dependency |
| SWR by default [4.1, 4.3] | Server components first | Little client-side fetching is needed |
| `ssr: false` in the root layout [2.3] | Inside a client component | An error in server components |
| Hand-written theme script [6.5] | `next-themes` | Already in `docs/ui.md` |
| `new Date()` in render [6.6] | Event handler, or after `await io()` | Can fail the build |
| `localStorage` in a `useState` initialiser [5.12] | Not during render | Does not exist on the server |
| Cache invalidation in `after()` [3.10] | `updateTag` in the action | Users must see their own changes |
| Session cookie in logs [3.10] | Never logged | `docs/auth.md`, section 7 |
| `content-visibility` and inline styles [5.14, 6.2] | Pagination and component props | `docs/ui.md`, rule 2 |

Adding a package or changing `next.config.ts` still needs an approved plan (`docs/ai-workflow.md`).

## 10. Before merging a change

- [ ] No independent `await`s run one after another
- [ ] Session reads and uncached data are inside `<Suspense>`, with a fallback that matches the final layout
- [ ] Every new Server Action checks the user, then validates its input
- [ ] No request or user data is held in module variables
- [ ] Client components receive only the fields they use
- [ ] Cached user data is keyed and tagged by `userId`, and every change to it calls `updateTag`
- [ ] Large components not needed at first are loaded on demand; there are no new barrel files
- [ ] No effect copies props into state, handles a user action or fetches data
- [ ] No component is defined inside another, and no prop or state is mutated
- [ ] There are no hydration warnings in the browser console
- [ ] `npm run lint` and `npm run build` pass
