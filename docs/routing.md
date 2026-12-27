# Routing

How URLs, folders and route protection work in this app. It uses the Next.js 16 App Router, where folders inside `app/` define the URLs.

This describes the target. Today only `/`, `/login`, `/signup` and `/api/health` exist, `/` is still the starter page, and there is no `proxy.ts`, so **nothing is protected yet**.

Related: `docs/auth.md` has the full authentication code, `docs/ui.md` describes each page, and `docs/best-practices.md` covers loading data quickly.

## 1. Rules

1. **Every route requires sign-in unless it is on the public list.** `proxy.ts` enforces this before anything renders.
2. **The proxy is the first check, not the only one.** Pages, Server Actions, Route Handlers and data functions check the session too.
3. **URLs name resources, not actions.** `/expenses`, not `/view-expenses`.
4. **One folder per resource, with the same name everywhere**: in the URL, the API and `lib/data/`.
5. **Use Next.js file conventions.** No custom router and no route tables.
6. **State worth sharing or reloading goes in the URL.** Modals and menus do not.

## 2. Route map

"All routes under `/app/*` are protected" refers to the `app/` directory. It is not part of the URL: the dashboard is `/dashboard`, not `/app/dashboard`.

| URL | File in `app/` | Access |
| --- | --- | --- |
| `/login` | `(auth)/login/page.tsx` | Public |
| `/signup` | `(auth)/signup/page.tsx` | Public |
| `/` | `page.tsx`, which redirects to `/dashboard` | Signed in |
| `/dashboard` | `(signed-in)/dashboard/page.tsx` | Signed in |
| `/expenses` | `(signed-in)/expenses/page.tsx` | Signed in |
| `/categories` | `(signed-in)/categories/page.tsx` | Signed in |
| `/settings` | `(signed-in)/settings/page.tsx` | Signed in |
| `/api/auth/*` | `api/auth/[...nextauth]/route.ts` | Public; NextAuth's own endpoints |
| `/api/health` | `api/health/route.ts` | Public; returns only a status |
| Any other `/api/*` | `api/<resource>/route.ts` | Signed in |

Adding and editing happen in modals (`docs/ui.md`, section 5), so there are no `/expenses/new` or `/expenses/[id]/edit` pages.

Update this table when you add a route.

## 3. Folder structure

```text
proxy.ts                      Route protection, next to app/
app/
  layout.tsx                  Root layout: <html>, <body>, providers
  page.tsx                    Redirects to /dashboard
  not-found.tsx               Unknown URLs
  global-error.tsx            Errors in the root layout
  (auth)/                     Signed-out pages; not part of the URL
    layout.tsx
    actions.ts                logIn, signUp, logOut
    _components/
    login/page.tsx
    signup/page.tsx
  (signed-in)/                Pages with the app shell; not part of the URL
    layout.tsx                Skip link, header, <main>
    error.tsx                 Keeps the header when a page fails
    not-found.tsx             Shown by notFound()
    _components/              Shared by several signed-in pages
    dashboard/page.tsx
    expenses/
      page.tsx
      actions.ts              Server Actions for expenses
      _components/            Used only by /expenses
    categories/
    settings/
  api/
    auth/[...nextauth]/route.ts
    health/route.ts
lib/data/expenses.ts          Reads and writes; never inside app/
```

| Folder | Meaning |
| --- | --- |
| `expenses` | A URL segment. It has a URL only once it contains `page.tsx` or `route.ts`. |
| `[id]` | A value taken from the URL |
| `(auth)` | A route group: shares a layout and adds nothing to the URL |
| `_components` | Private: can never become a route |

- **A route group does not protect anything.** `(signed-in)` only shares a layout. A page in the wrong group is still protected, because the proxy looks at the URL.
- Two groups must not define the same URL.
- Keep one root layout. Moving between different root layouts reloads the whole page.
- Keep a component in the route's own `_components`. Move it up when a second route needs it.

## 4. Naming

| Rule | Yes | No |
| --- | --- | --- |
| Plural nouns for collections | `/expenses` | `/expense`, `/expense-list` |
| Lowercase, words joined by hyphens | `/recurring-expenses` | `/recurringExpenses` |
| No verbs; the action is a form or an HTTP method | `DELETE /api/expenses/[id]` | `/api/deleteExpense` |
| The words the UI uses | `/categories` | `/tags` |
| `[id]` for the resource; a specific name for one nested in it | `/expenses/[id]/receipts/[receiptId]` | `/expenses/[expense]` |
| At most one resource inside another | `/expenses?category=…` | `/categories/[id]/expenses/[expenseId]` |
| No user IDs | `/settings` | `/users/[userId]/settings` |

Single-purpose pages such as `/dashboard`, `/settings` and `/login` are singular because there is only one of each.

If a resource ever needs full pages, use these and no others:

| URL | Page |
| --- | --- |
| `/expenses` | List |
| `/expenses/new` | Create |
| `/expenses/[id]` | View |
| `/expenses/[id]/edit` | Edit |

A fixed segment wins over a dynamic one, so `/expenses/new` is never read as an ID. Avoid catch-all segments (`[...slug]`): they hide which URLs exist. NextAuth's endpoint is the only one.

## 5. Route protection

Next.js 16 renamed `middleware.ts` to `proxy.ts`. The old name is deprecated; do not create it. There is one proxy file per project, at the root.

```text
Request
  -> Excluded by the matcher (build assets, /api/auth/*)?  Continue
  -> On the public list?                                   Continue
  -> Valid session cookie?                                 Continue
  -> Starts with /api/?                                    401 JSON
  -> Anything else                                         Redirect to /login?callbackUrl=...
```

```ts
// proxy.ts
import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

export const proxy = NextAuth(authConfig).auth;

export const config = {
  matcher: ["/((?!api/auth/|_next/static/|_next/image|favicon\\.ico$).*)"],
};
```

The public list and the decision itself are in `auth.config.ts`. See `docs/auth.md`, section 3, which is the reference if the two files ever differ.

- **Protected by default.** The matcher covers every URL except the exclusions. Never replace it with a list of protected paths, because a forgotten one would be public.
- **To make a route public**, add its exact path to `PUBLIC_PATHS` and to the table in section 2. Say why in the pull request.
- **Files count too.** Anything in `public/`, and generated files such as `/robots.txt`, `/sitemap.xml` and `/icon.png`, needs sign-in unless listed.
- **Keep it fast.** The proxy reads the cookie only. No database queries.

### Why the proxy is not enough

| Gap | Covered by |
| --- | --- |
| It cannot see that a session was revoked | `requireUserId()` in the page and the data layer |
| It does not know who owns a record | Queries that filter by `userId` in `lib/data/` |
| Server Actions run on the URL of the page that uses them, so an action used on `/login` is public | `requireUserId()` as the first line of every action, except logging in, signing up and logging out |

Do not put the only session check in a layout. Layouts do not re-run on every navigation.

## 6. Pages

A page is a server component that lays out sections. Anything that waits for the request (the session, `params`, `searchParams` or the database) goes in a child component under `<Suspense>`, or the build fails.

```tsx
// app/(signed-in)/expenses/page.tsx
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Expenses | Expense Tracker" };

type Props = PageProps<"/expenses">;

export default function ExpensesPage({ searchParams }: Props) {
  return (
    <>
      <PageHeading>Expenses</PageHeading>
      <Suspense fallback={<ExpenseListSkeleton />}>
        <ExpenseList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ExpenseList({ searchParams }: Pick<Props, "searchParams">) {
  const filters = parseExpenseFilters(await searchParams);
  const expenses = await getExpenses(filters); // Calls requireUserId()
  return <ExpenseTable expenses={expenses} />;
}
```

- `PageProps`, `LayoutProps` and `RouteContext` are global types made from the folders. Leave route groups out: `PageProps<"/expenses">`. Run `npx next typegen` after adding a route.
- `params` and `searchParams` are promises. Pass them down and await them inside the boundary.
- Every page exports a unique `title`.

### Dynamic segments

The ID comes from the address bar, so it can be anything. The data function checks its format and its owner, and returns `null` for both "missing" and "not yours":

```tsx
async function ExpenseDetails({
  params,
}: Pick<PageProps<"/expenses/[id]">, "params">) {
  const expense = await getExpense((await params).id);
  if (!expense) notFound();
  return <ExpenseCard expense={expense} />;
}
```

Do not use `generateStaticParams` for user data. It builds pages ahead of time, without a user.

### Search parameters

Filters and page numbers live in the URL. Use these names:

| Name | Meaning | Example |
| --- | --- | --- |
| `q` | Search text | `?q=lunch` |
| `category` | Category ID | `?category=665f…` |
| `from`, `to` | Dates, both included | `?from=2026-12-01&to=2026-12-31` |
| `page` | Page number, from 1 | `?page=2` |

- Leave out defaults: `/expenses`, not `/expenses?page=1`.
- Changing a filter removes `page`.
- Validate every value. Each can be missing, wrong or repeated (an array). Fall back to the default instead of showing an error.
- Never put amounts, descriptions, email addresses or tokens in a URL. URLs end up in history and logs. Search text is the one exception, because the user chose to type it.

## 7. Loading, errors and missing pages

| Situation | Use |
| --- | --- |
| A section is loading | `<Suspense>` around that section. Prefer it to `loading.tsx`, which replaces the whole page, including the title and filters. |
| A section failed | A boundary made with `catchError` from `next/error` around that section |
| A page failed | `(signed-in)/error.tsx` |
| The root layout failed | `app/global-error.tsx`, with its own `<html>` and `<body>` |
| A record is missing or belongs to someone else | `notFound()`, which shows `(signed-in)/not-found.tsx` |
| The URL matches no route | `app/not-found.tsx`. Signed-out visitors go to `/login` first. |

- Error files must start with `"use client"`. They receive `error` and `retry`; call `retry()` from the **Try again** button. Older examples use `reset`, which does not fetch the data again.
- Do not show `error.message` to users. Log it.
- Inside `<Suspense>`, `notFound()` shows the right page but the status is `200`, because the response has already started. Route Handlers return a real `404`.

## 8. Moving between pages

| Need | Use |
| --- | --- |
| A link to a page | `<Link>` from `next/link` |
| A link to a Route Handler, such as a file download | `<a>` |
| Go somewhere after saving | `redirect()` in the Server Action |
| Change filters in the browser | `router.replace()` in a transition |
| Permanently rename a URL | `redirects` in `next.config.ts` |

- `redirect()` and `notFound()` work by throwing. Call them outside `try`/`catch`, or rethrow.
- Import `useRouter` from `next/navigation`, not `next/router`.
- Only redirect to paths written in the code. `callbackUrl` is the exception, and NextAuth checks it.
- Do not send signed-in visitors away from `/login` in the proxy; a revoked session would loop (`docs/auth.md`, section 3).
- Next.js hides the previous page instead of removing it. Close modals and menus, and clear passwords, on leave (`docs/ui.md`, section 6).

Parallel routes (`@slot`) and intercepting routes (`(.)folder`) can give a modal its own URL. This app does not need that; propose it in a plan before using it.

## 9. Route Handlers

Pages read from `lib/data/` directly and change data with Server Actions. **Add a Route Handler only when something other than our own pages calls it**: a webhook, a health check, a file download or an external client. Do not `fetch` your own API from a server component.

| Request | Does | Success |
| --- | --- | --- |
| `GET /api/expenses` | List | `200` |
| `POST /api/expenses` | Create | `201` |
| `GET /api/expenses/[id]` | Read | `200` |
| `PATCH /api/expenses/[id]` | Change some fields | `200` |
| `DELETE /api/expenses/[id]` | Delete | `204` |

| Failure | Status |
| --- | --- |
| Invalid input | `400` |
| Not signed in | `401` |
| Missing, or belongs to someone else | `404`, never `403`, which would reveal that it exists |

- Return errors as `{ "error": "Not found" }`.
- Check the user with `getUserId()` and return `401`. `requireUserId()` redirects, which is wrong for an API.
- `GET` never changes anything.
- A folder cannot hold both `page.tsx` and `route.ts`. Keep handlers in `app/api/`.
- Do not export `runtime` or `dynamic`; Cache Components does not support them.

`docs/auth.md`, section 6, has a complete example.

## 10. Adding a route

1. Choose the URL using section 4, and add it to the table in section 2.
2. Create the folder: `(signed-in)/` for pages, `api/` for handlers.
3. Add the page, with a `title`, and `<Suspense>` around anything that waits.
4. Read and write through `lib/data/`, which checks the user.
5. Add a link in the navigation if it is a main page.
6. Run `npx next typegen`.

Before merging:

- [ ] The URL is a resource name and follows section 4
- [ ] `PUBLIC_PATHS` is unchanged, or the addition is deliberate
- [ ] Signed out, the page redirects to `/login` and returns after signing in; an API returns `401`
- [ ] A made-up ID and another user's ID both show "not found"
- [ ] Broken search parameters fall back to defaults
- [ ] Loading, error and empty states exist
- [ ] `npm run lint` and `npm run build` pass
