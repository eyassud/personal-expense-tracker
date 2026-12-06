# Data Fetching

How the app reads data: expense lists, the dashboard, categories, the current user, and any other data the UI shows. Three rules sit above everything else:

1. **All data is fetched on the server, in Server Components.** Pages and async Server Components call the Data Access Layer (`src/lib/data/`), which queries MongoDB. Client Components never fetch: no `fetch`, no `useEffect` loading, no SWR or React Query, no Server Action used as a read.
2. **No route handler exists to feed the UI.** The app never calls its own API. There is no `/api/expenses` for a page or component to load from. Data reaches Client Components only as props (or a promise created on the server) rendered by a Server Component.
3. **Every read is authorized on the server and scoped to the signed-in user.** Each exported DAL function calls `requireUser()` itself, filters every query by that user's `userId`, and returns a minimal DTO. The `ownedByUser` plugin refuses any query that forgets the filter. A user can only ever read their own data.

> Read with: `docs/auth.md` (§1 rules, §4.3 `requireUser()`, §5 ownership), `docs/best-practices.md` (§1 waterfalls, §3 server-side performance), `docs/routing.md` (§4.3 search params, §6 loading and errors, §7 route handlers), `docs/errors-and-validation.md` (§4.2 errors in Server Components), `docs/data-mutations.md` (§7 cache updates after a write), `docs/SECURITY.md` (§7 keeping data out of the client).
>
> Check the bundled Next.js docs before writing data-loading code: `node_modules/next/dist/docs/app/getting-started/fetching-data.md`, `app/getting-started/caching.md`, `app/guides/data-security.md`, `app/guides/authentication-with-cache-components.md`, `app/guides/streaming.md`, and `app/api-reference/directives/{use-cache,use-cache-private}.md` and `functions/{cacheTag,cacheLife}.md`. This is Next.js 16.5 with **Cache Components** on: reads are request-time by default, request-time reads sit behind `<Suspense>`, and caching uses `"use cache"`, not `fetch` cache options or route segment config.

---

## 1. Where reads happen

| Code | May read data? | How |
|---|---|---|
| `page.tsx`, async Server Components in `_components/` | **Yes** | Call exported functions from `src/lib/data/` |
| `layout.tsx` | Only display data that can't leak or go stale in a harmful way (e.g. the header's user name), inside `<Suspense>` | Same DAL functions. A layout is **never** the auth check (auth.md §4.4) |
| `generateMetadata` | No user data | Titles are static (routing.md §6) |
| Client Components (`"use client"`) | **No** | Receive DTOs as props, or a server-created promise unwrapped with `use()` (§5) |
| Server Actions | Only what the mutation itself needs (e.g. loading the record before an update) | Never as a way for the client to load data (§7) |
| Route handlers (`route.ts`) | Not for the UI | Only NextAuth's handler and documented non-UI downloads (§7) |
| `src/lib/data/` | **This is where queries live** | Mongoose models, always scoped by `userId` |

A read never writes as a side effect. The one reviewed exception is `verifySession()` refreshing a session's `lastSeenAt` (auth.md §6.3).

---

## 2. How a read flows

```
Browser ── GET /app/expenses?category=… ──▶ Proxy (withAuth): JWT present? ──no──▶ /sign-in
                                                 │ yes (optimistic only)
                                                 ▼
page.tsx  (Server Component, doesn't await)
  │ renders the static shell: heading, toolbar, <Suspense fallback={<Skeleton/>}>
  ▼
async <ExpenseList searchParams={…}>  (Server Component inside Suspense)
  │ parses searchParams with Zod (invalid → defaults)
  │ calls listExpenses(filters)
  ▼
DAL  src/lib/data/expenses.ts  ("server-only")
  │ requireUser()           verified session → { userId }   (React.cache: once per request)
  │ connectDB()
  │ ExpenseModel.find({ userId, … }).select(…).lean()       ownedByUser guard checks the filter
  │ toExpenseDTO(doc)       plain object, only the fields the UI needs
  ▼
Server Component renders rows, passes DTOs to Client Components as props
  ▼
HTML + RSC payload stream to the browser (no extra request from the client)
```

| Layer | Owns | Never does |
|---|---|---|
| Page / Server Component | Layout, Suspense boundaries, parsing `params` / `searchParams`, `notFound()`, choosing which DAL calls to make | Imports Mongoose, reads `userId` from the URL, passes raw documents to the client |
| DAL (`src/lib/data/`) | `requireUser()`, ownership filters, projections, DTO mapping, caching | Knows about JSX, HTTP, or search param strings |
| Client Component | Interactivity: filters, menus, forms, charts | Fetches data, holds the source of truth for server data |

---

## 3. The Data Access Layer

### 3.1 Files

```
src/lib/data/
  auth.ts            getCurrentUser()                         (exists)
  expenses.ts        listExpenses(), getExpense()             one file per resource
  categories.ts      listCategories(), getCategory()
  dashboard.ts       getDashboard(month)                      (exists: month + previous month summaries, hasExpenses)
  cache-tags.ts      tag names shared by reads and actions (§6.3)
  dto.ts             ExpenseDTO, CategoryDTO, … and their mappers (or next to each resource)
```

Every file starts with `import "server-only"`, so importing it from a Client Component is a build error. Client Components may still `import type { ExpenseDTO }` from these files: type-only imports are erased and don't pull in the module.

### 3.2 Anatomy of a read function

```ts
// src/lib/data/expenses.ts
import "server-only";

import { cache } from "react";

import { requireUser } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connect";
import { ExpenseModel } from "@/lib/db/models";
import { objectId } from "@/lib/validation/primitives";

export type ExpenseDTO = {
  id: string;
  date: string;          // "YYYY-MM-DD"
  amount: number;        // cents
  description: string;
  categoryId: string;
};

function toExpenseDTO(doc: {
  _id: unknown; date: Date; amount: number; description: string; categoryId: unknown;
}): ExpenseDTO {
  return {
    id: String(doc._id),
    date: doc.date.toISOString().slice(0, 10),
    amount: doc.amount,
    description: doc.description,
    categoryId: String(doc.categoryId),
  };
}

/** One expense of the current user, or null if it doesn't exist or isn't theirs. */
export const getExpense = cache(async (expenseId: string): Promise<ExpenseDTO | null> => {
  const { userId } = await requireUser();                      // 1. identity from the session
  if (!objectId.safeParse(expenseId).success) return null;     // 2. cheap check before any query
  await connectDB();
  const doc = await ExpenseModel.findOne(
    { _id: expenseId, userId },                                // 3. always { _id, userId }
    { date: 1, amount: 1, description: 1, categoryId: 1 },     // 4. project only what the DTO uses
  ).lean();
  return doc ? toExpenseDTO(doc) : null;                       // 5. DTO, never the document
});
```

The steps, in order:

1. **`requireUser()` first.** Every exported function gets the user itself. Callers never pass a `userId` (auth.md rule 2). `requireUser()` is deduplicated with `React.cache`, so ten DAL calls in one request verify the session once.
2. **Validate arguments** that came from the URL (`params`, `searchParams`) before querying. An invalid id returns `null` with no database call (best-practices.md §1.2).
3. **Scope every query to the user.** `findOne({ _id, userId })`, never `findById`. Lists filter `{ userId, … }`. Aggregates start with `{ $match: { userId: new Types.ObjectId(userId) } }` (aggregates don't cast strings). The `ownedByUser` guard throws if the filter is missing, so a mistake fails loudly instead of leaking data.
4. **Project and `.lean()`.** Ask MongoDB only for the fields the DTO needs, and skip Mongoose document hydration on reads.
5. **Return a DTO**: a plain object with an explicit field list, ids as strings, dates as strings, money as integer cents. Never a Mongoose document, never `userId`, `passwordHash`, session data, or internal fields (auth.md rule 6, best-practices.md §3.6).

Other conventions:

- **Not found and not yours look the same.** Both return `null`, and the page calls `notFound()` (auth.md rule 5, §5.3). Never return 403 or a message that confirms the record exists.
- **Wrap with `React.cache`** any getter that several components call in one request (current user, categories, the dashboard month). Pass primitive arguments only (`string`, `"YYYY-MM"`), because `cache` compares with `Object.is` (best-practices.md §3.9).
- **Check references across collections with the same user.** When a read joins data (expenses → category names), load the categories with `{ userId, _id: { $in: ids } }`, or `populate()` with `match: { userId }`. Never trust that a stored reference points to the same user's document.
- **Internal helpers that take a `userId`** stay unexported (for example the `"use cache"` functions in §6). Only exported functions are callable from pages, and every exported function calls `requireUser()`.
- **No `process.env` outside `src/lib/env.ts`** and the modules that already use it (SECURITY.md §3).

### 3.3 Lists, filters and pagination

```ts
// src/lib/data/expenses.ts
export type ExpenseFilters = {
  from: string; to: string;               // "YYYY-MM-DD", already validated
  categoryIds: string[];                  // validated ObjectId strings
  q?: string;
  sort: "date-desc" | "date-asc" | "amount-desc" | "amount-asc";
  cursor?: string;
};

export async function listExpenses(filters: ExpenseFilters) {
  const { userId } = await requireUser();
  await connectDB();
  const query = {
    userId,                                                        // first, always
    date: { $gte: toUtcMidnight(filters.from), $lte: toUtcMidnight(filters.to) },
    ...(filters.categoryIds.length && { categoryId: { $in: filters.categoryIds } }),
    ...(filters.q && { description: { $regex: escapeRegex(filters.q), $options: "i" } }),
  };
  const docs = await ExpenseModel.find(withCursor(query, filters))
    .sort(sortFor(filters.sort))
    .limit(PAGE_SIZE + 1)                                          // one extra → "has next page"
    .select({ date: 1, amount: 1, description: 1, categoryId: 1 })
    .lean();
  // … map to DTOs, build the next opaque cursor
}
```

- **Always bound the result.** Lists use a page size and cursor pagination (routing.md §4.3). Never load all of a user's expenses to filter or sum them in JavaScript.
- **Category ids in filters are just another filter value.** Because the query always includes `userId`, another user's category id matches nothing.
- **Escape user text** before using it in `$regex`. Never pass a `searchParams` value into a query object without validation: an object where a string was expected (`?q[$ne]=x`) is a NoSQL injection.
- **Use the indexes.** Every index leads with `userId` (`{ userId, date, _id }`, `{ userId, categoryId, date }`). Write queries and sorts that match them. Check new query shapes with the MongoDB MCP server's `explain` tool.
- **Totals come from `monthlySummaries`**, not from aggregating `expenses` on every page view. Only `src/lib/data/monthly-summaries.ts` writes them (CLAUDE.md). Reads of summaries go through a DAL function that calls `requireUser()`.

---

## 4. Pages and Server Components

### 4.1 The page shape

```tsx
// src/app/app/expenses/page.tsx
import { Typography } from "@heroui/react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { ExpenseList } from "./_components/expense-list";
import { ExpenseListSkeleton } from "./_components/expense-list-skeleton";

export const metadata: Metadata = { title: "Expenses" };

export default function ExpensesPage({ searchParams }: PageProps<"/app/expenses">) {
  // Doesn't await anything: the heading is part of the static shell.
  return (
    <div className="flex flex-col gap-6">
      <Typography.Heading level={1}>Expenses</Typography.Heading>
      <Suspense fallback={<ExpenseListSkeleton />}>
        <ExpenseList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
```

```tsx
// src/app/app/expenses/_components/expense-list.tsx   (Server Component: no "use client")
import { listExpenses } from "@/lib/data/expenses";
import { expenseFiltersSchema } from "@/lib/validation/expense-filters";

type Props = Pick<PageProps<"/app/expenses">, "searchParams">;

export async function ExpenseList({ searchParams }: Props) {
  const filters = expenseFiltersSchema.parse(await searchParams);   // invalid values → defaults
  const page = await listExpenses(filters);
  if (page.items.length === 0) return <ExpensesEmptyState />;
  return <ExpenseTable rows={page.items} nextCursor={page.nextCursor} />;   // DTOs as props
}
```

- **Pages don't `await` at the top.** Each data-dependent region is its own async Server Component inside `<Suspense>`, with a HeroUI `Skeleton` fallback that matches the final layout (best-practices.md §1.6, UI.md §7.2). With Cache Components, reading cookies (`requireUser()`), `params` or `searchParams` outside a boundary is a build error.
- **`params` and `searchParams` are Promises.** Pass the promise down and await it inside the boundary that needs it. Type pages with the generated `PageProps<"/route">`.
- **Parse `searchParams` with a Zod schema** whose fields all have defaults, so a mistyped link shows the default view instead of an error (routing.md §4.3). Use `.catch()` per field so one bad value doesn't reset the others.
- **Missing or foreign records:** the DAL returns `null` and the component calls `notFound()` from `next/navigation`. The `app/app/not-found.tsx` boundary renders inside the shell.
- **Unexpected failures throw** to the nearest `error.tsx`. Don't wrap reads in `try/catch` to render a message, except for an optional region that can show a smaller `Alert` in place (errors-and-validation.md §4.2).
- **No legacy segment config.** Don't add `export const dynamic`, `revalidate`, or `fetchCache`. They don't apply under Cache Components (routing.md §6).
- **A page that reads no data** still calls `await requireUser()` inside a Suspense boundary (auth.md §4.4).

### 4.2 Avoiding waterfalls

Each sequential `await` is another round trip to MongoDB.

- **Sibling regions fetch in parallel** by being separate async components rendered side by side under a page that doesn't await (best-practices.md §3.7). The dashboard's total card, category breakdown and recent expenses are three components, not one component with three awaits.
- **Independent reads inside one component or DAL function use `Promise.all`** (best-practices.md §1.5).
- **Prefer one query over N.** Load category names for a page of expenses with one `$in` query, not one query per row (best-practices.md §3.8).
- **Share one fetch between siblings** by calling the same `React.cache`-wrapped getter in each (it runs once), or by creating the promise once in the parent and unwrapping it with `use()` in each child.
- **Don't split a boundary when the data decides the layout** (for example, the first-run empty state replaces the whole dashboard grid). Await it once, at the boundary that needs it.

---

## 5. Getting data into Client Components

Client Components exist for interactivity. They get data from the server; they never go and get it.

### 5.1 Props (default)

The Server Component fetches, then renders the Client Component with **only the fields it displays**:

```tsx
// Server Component
const categories = await listCategories({ includeArchived: false });
return <AddExpenseForm categories={categories.map(({ id, name }) => ({ id, name }))} />;
```

- Props cross the network in the HTML and RSC payload, so anything passed is visible to the user in the browser. Pass DTOs, never documents (best-practices.md §3.6, SECURITY.md §7).
- Props must be serializable: strings, numbers, booleans, `null`, plain objects and arrays of those. Prefer strings for dates (`"YYYY-MM-DD"`) and integer cents for money. No `ObjectId`, Mongoose documents, class instances or functions.
- Don't pass both a list and a derived copy of it (best-practices.md §3.2).

### 5.2 A server-created promise with `use()`

When a Client Component should render before its data arrives, the **Server Component** starts the DAL call without awaiting it and passes the promise. The Client Component unwraps it with React's `use()` inside a `<Suspense>` boundary:

```tsx
// Server Component
export function ExpenseChartSection({ month }: { month: string }) {
  const summary = getMonthlySummary(month);     // started on the server, not awaited
  return (
    <Suspense fallback={<ChartSkeleton />}>
      <SpendingChart summary={summary} />        {/* "use client"; calls use(summary) */}
    </Suspense>
  );
}
```

This is still server-side fetching: the query runs in the DAL on the server, and only the resolved DTO is streamed. The client never makes a request of its own. The same pattern shares the current user with client components through context (Next's auth-with-cache-components guide, Step 3), but here the header gets `{ name }` through props (auth.md §7.3).

### 5.3 Changing what's shown: the URL, not a fetch

Filters, sorting, pagination, the selected month and tabs live in the URL (routing.md §4.3). A Client Component that changes them updates the URL, and the server renders the new data:

```tsx
"use client";
// in a filter control
router.replace(`/app/expenses?${nextParams}`, { scroll: false });   // the server re-renders the list
```

- Use `router.replace` for filter changes and `<Link>` / `router.push` for moving between pages of results.
- Wrap the navigation in `startTransition` to keep the current list visible (with a pending indicator) while the new one streams in, instead of falling back to the skeleton.
- After a mutation, the Server Action's `updateTag` / `refresh` re-renders the page with fresh data in the same response (data-mutations.md §7). The client never refetches or patches a local copy.

### 5.4 What Client Components must not do

- No `fetch`, `axios`, `XMLHttpRequest`, or `EventSource` calls to load data.
- No `useEffect` that loads data on mount, and no polling.
- No SWR, React Query, or any other client data library.
- No calling a Server Action to read data (§7).
- No `useSession()` / `SessionProvider`, and no request to `/api/auth/session` for identity (auth.md §2).
- No browser storage as a data source (best-practices.md §4.4).

---

## 6. Caching

### 6.1 The default: request-time, no cache

With Cache Components, a DAL read that calls `requireUser()` runs at request time on every request and isn't stored anywhere. That's the default and it's correct for most of this app: the data is per-user, small, indexed, and must reflect the user's latest writes. **Don't add caching until a measured need exists.**

`React.cache` (§3.2) is not cross-request caching. It only deduplicates calls within one render, and it's always allowed.

### 6.2 When a read is cached: the userId pattern

If a read is expensive and read far more often than it changes (for example the dashboard summary for a past month), cache it on the server with `"use cache"`, keyed by the user id, following Next's auth-with-cache-components guide (Step 4) and auth.md §5.1:

```ts
// src/lib/data/dashboard.ts
import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { requireUser } from "@/lib/auth/session";
import { tags } from "@/lib/data/cache-tags";

/** Exported: resolves the user from the session, then reads that user's data only. */
export async function getMonthlySummary(month: string): Promise<MonthlySummaryDTO | null> {
  const { userId } = await requireUser();          // never inside the cached scope
  if (!isMonthKey(month)) return null;
  return getMonthlySummaryCached(userId, month);
}

/** Unexported: callable only from this module, after requireUser(). */
async function getMonthlySummaryCached(userId: string, month: string) {
  "use cache";
  cacheTag(tags.summaries(userId));
  cacheLife("hours");

  await connectDB();
  const doc = await MonthlySummaryModel.findOne({ userId, month }).lean();
  return doc ? toMonthlySummaryDTO(doc) : null;     // the cached value is the DTO
}
```

Rules for every cached read:

- **The exported getter calls `requireUser()` and passes `userId` in.** The `"use cache"` function is **unexported**, so no caller can ask for another user's data by passing a different id.
- **`userId` is an argument**, so it's part of the cache key: two users can never share an entry. A `"use cache"` scope can't read `cookies()` or `headers()` anyway.
- **Never cache authorization.** `requireUser()`, `getVerifiedUser()`, and `verifySession()` are never wrapped in `"use cache"`, `"use cache: remote"` or `"use cache: private"`, and never called inside a cached scope: a cached "yes" would outlive a revoked session (auth.md §4.3).
- **Cache the DTO, not the document.** Cached values must be serializable, and a DTO keeps internal fields out of the cache too.
- **Tag with the user id only** and set a `cacheLife` in every cached scope. Cache keys and tags are stored in plain text: no emails, names, tokens, or other personal data in arguments or tags.
- **Every write that changes the data calls `updateTag`** with the same tag, so the user sees their change immediately (data-mutations.md §7). A cached read without a matching invalidation is a bug.
- **Plain `"use cache"` is in-memory and per instance.** It's evicted under memory pressure and not shared between server instances. Don't rely on it for correctness. `"use cache: remote"` needs an approved plan (it adds infrastructure).
- **Don't use `"use cache: private"` for user data** in this app. Its main use, caching the session read itself, conflicts with the rule above, and the userId pattern covers per-user data with server-side invalidation.

### 6.3 Tag names

Reads and actions import tag names from one module, so they can't drift apart:

```ts
// src/lib/data/cache-tags.ts
import "server-only";

export const tags = {
  expenses: (userId: string) => `expenses:${userId}`,
  categories: (userId: string) => `categories:${userId}`,
  summaries: (userId: string) => `summaries:${userId}`,
} as const;
```

Create this file with the first cached read. Until then, no read is cached and actions use `refresh()` (data-mutations.md §7).

---

## 7. What's not allowed, and why

| Not allowed | Why | Instead |
|---|---|---|
| A `route.ts` that returns data for the app's own pages or components (`GET /api/expenses`) | An extra public endpoint to secure, an extra network hop, and a second authorization path to keep in sync | A Server Component calls the DAL directly |
| `fetch` / SWR / React Query / `useEffect` loading in a Client Component | Client waterfalls, loading spinners after hydration, data and logic in the bundle, and a public endpoint behind it | Props or a server-created promise (§5) |
| A Server Action used to read data | Actions are POST-only, run one at a time per client, can't be cached, and re-render the route. They're for mutations | A Server Component read, driven by the URL (§5.3) |
| Querying Mongoose in `src/app/` | Skips the DAL's `requireUser()`, projections and DTOs | Call `src/lib/data/` (CLAUDE.md, routing.md §2.1) |
| Accepting a `userId` from `params`, `searchParams`, props or headers | Lets a user ask for another user's data | `requireUser()` inside the DAL (auth.md rule 2) |
| `getServerSession()` to decide what data to return | It doesn't check revocation | `requireUser()` (auth.md §4.3) |
| Treating Proxy or a layout as the access check | Proxy doesn't hit the database; layouts don't re-render on client navigation | The DAL's `requireUser()` on every read (auth.md §4.4) |
| Fetching data in Server Components through `fetch("http://localhost:3000/api/…")` | A pointless HTTP round trip to itself that loses the request's cookies | Import and call the DAL function |

**Route handlers that remain allowed** are not data sources for the UI: NextAuth's `/api/auth/[...nextauth]` (data-mutations.md §9), and a future `GET`-only download such as a CSV export, which the browser opens as a file (routing.md §7). Each one calls `getVerifiedUser()` first, returns `401` JSON without a user, reads through the same DAL functions, and needs an approved plan.

---

## 8. Security checklist for every read

- [ ] The DAL module starts with `import "server-only"`.
- [ ] The exported function calls `requireUser()` before any data access, and takes no `userId` parameter.
- [ ] Every query filters on `userId` (`{ _id, userId }` for single records), and aggregates start with `{ $match: { userId } }`. No `findById`, `bulkWrite`, `Model.collection`, or `populate()` without `match: { userId }`.
- [ ] Ids and other values from `params` / `searchParams` are validated with Zod before use. Text used in `$regex` is escaped. No raw query objects from input.
- [ ] A missing or foreign record returns `null`, and the page calls `notFound()`.
- [ ] The function returns a DTO with an explicit field list. No `userId`, `passwordHash`, session or token data, and no Mongoose documents reach props.
- [ ] Client Components receive only the fields they render.
- [ ] Any cached read follows §6.2: unexported cached function, `userId` as argument, tag from `cache-tags.ts`, matching `updateTag` in every action that changes the data, no authorization inside the cache.
- [ ] No user data in page titles, metadata, URLs (other than ids), or logs (routing.md §6, SECURITY.md §8).

What a request for someone else's record looks like end to end is in auth.md §5.3: the query includes *your* `userId`, matches nothing, and the page 404s.

---

## 9. Review checklist

- [ ] Every read happens in a Server Component through an exported function in `src/lib/data/`. No Client Component fetches, no route handler feeds the UI, no Server Action is used as a read.
- [ ] The page doesn't await at the top level. Each data region is an async Server Component inside `<Suspense>` with a matching `Skeleton` fallback.
- [ ] `params` / `searchParams` are awaited inside a boundary and parsed with a Zod schema that falls back to defaults.
- [ ] Independent reads run in parallel (separate components or `Promise.all`). No per-row queries.
- [ ] Queries are bounded (`limit`, pagination), projected, `.lean()`, and match an index that leads with `userId`.
- [ ] Shared getters are wrapped in `React.cache` with primitive arguments.
- [ ] The security checklist (§8) passes.
- [ ] `npm run lint` and `npm run build` pass. Manually: with two users A and B, B's ids in A's URLs and filters show 404 or nothing, and the RSC payload for A's pages contains none of B's data.
