# Data Mutations

How the app changes data: creating, editing and deleting expenses and categories, account settings, and anything else that writes to the database. Three rules sit above everything else:

1. **Every mutation goes through a Next.js Server Action.** No route handler (`route.ts`) changes data, and the browser never calls `fetch` to write. The one exception is NextAuth's own sign-in and sign-out endpoint (§9).
2. **Server Actions take strongly typed inputs, never `FormData`.** Each action receives one plain object whose type comes from a shared Zod schema. Forms build that object from typed state.
3. **The server is the only authority.** TypeScript types are erased at runtime and anyone can POST to an action, so every action validates its input with Zod `safeParse` and finds the user itself before touching data. Client-side validation and optimistic UI are conveniences only.

> Read with: `docs/errors-and-validation.md` (Zod schemas, the `ActionResult` contract, `runAction`, error display), `docs/auth.md` (§4 `requireUser()`, §5 ownership, §6 auth flows), `docs/best-practices.md` (§1.4 waterfalls, §3.1 authenticate inside actions, §3.6 minimal DTOs), `docs/routing.md` (§7 route handlers), `docs/UI.md` (form and toast behavior), `docs/SECURITY.md`.
>
> Check the bundled Next.js docs before writing an action: `node_modules/next/dist/docs/app/getting-started/mutating-data.md`, `app/guides/server-actions.md`, `app/guides/data-security.md`, `app/getting-started/revalidating.md`, and `app/api-reference/functions/{updateTag,refresh,revalidatePath}.md`. This is Next.js 16.5 with Cache Components on, so cache updates use `updateTag` / `refresh`, not older `fetch` cache options.

---

## 1. What counts as a mutation

A mutation is any operation that **writes**: it inserts, updates or deletes a document, changes a session, or has another server-side effect (such as counting a rate-limit hit). Examples in this app:

- add, edit or delete an expense (and the `monthlySummaries` update that goes with it)
- create, rename, archive, restore or delete a category
- sign up, change password, sign out of all devices, delete account
- update profile, currency or timezone settings

Reads are not mutations. They happen in Server Components through `src/lib/data/` (best-practices.md §1, routing.md). A read must never write as a side effect, with one reviewed exception: `verifySession()` refreshes a session's `lastSeenAt` (auth.md §6.3).

---

## 2. How a mutation flows

```
Client Component (form or button)
  │ typed state → build input object: CreateExpenseInput
  │ optional: same Zod schema on the client for instant feedback
  │ startTransition(() => createExpense(input))
  ▼
Server Action  src/app/app/expenses/actions.ts   ("use server")
  │ runAction(...)                       errors → ActionResult (errors-and-validation.md §4.1)
  │ createExpenseSchema.safeParse(input) invalid → validationFailed()
  │ DAL call                             requireUser(), ownership, AppError, summaries
  │ updateTag(...) / refresh()           cached reads update in the same round trip
  ▼
returns ActionResult<DTO>  (or redirect())
  │
  ▼
Client: shows FieldError + Alert on failure, toast.success on success (UI.md)
```

| Layer | Owns | Never does |
|---|---|---|
| Client Component | Input state, client-side checks, pending UI, showing results | Writes data, calls `fetch` to write, keeps its own copy of server data as the source of truth |
| Server Action (`actions.ts`) | Parsing input, calling the DAL, cache updates, the result shape | Imports Mongoose models, reads `userId` from input, returns raw documents |
| DAL (`src/lib/data/`) | `requireUser()`, ownership filters, business rules, `AppError`s, summary upkeep | Knows about forms, `ActionResult` or HTTP |

---

## 3. Where actions live

```
src/app/app/expenses/actions.ts      createExpense, updateExpense, deleteExpense
src/app/app/expenses/categories/actions.ts    createCategory, renameCategory, archiveCategory, …
src/app/app/settings/actions.ts      changePasswordAction, signOutEverywhereAction, deleteAccountAction
src/app/(auth)/sign-up/actions.ts    signUp
```

- **One `actions.ts` per feature folder, next to the pages that use it**, with `"use server"` as its first line, so every export is a Server Action. Don't define actions inline inside Server Components: inline actions capture closure variables, which are harder to review even though Next encrypts them.
- **Only actions are exported** from an `actions.ts` file. Helpers it needs live in `src/lib/` (marked `server-only`) and are imported.
- **One action per user intent**, named as a verb plus a resource: `createExpense`, `archiveCategory`. Not one generic `saveExpense({ mode })`, and not one action per database call.
- **Actions call the DAL** (`src/lib/data/`), which in turn calls Mongoose. Actions never import from `src/lib/db/` (CLAUDE.md).
- Next strips unused actions from the client bundle, so they have no public endpoint. Still, treat **every exported action as a public HTTP endpoint**: anyone can call it with any arguments.

---

## 4. Typed inputs

### 4.1 The rule

An action takes **exactly one argument: a plain object typed from its Zod schema**. Never `FormData`, never the `(prevState, formData)` signature, never `any`, `unknown`-typed exports, or `Record<string, unknown>`.

```ts
// src/lib/validation/expense.ts  (isomorphic: no server-only imports)
export const createExpenseSchema = z.strictObject({
  amount: money,                    // "12.34" → 1234 (cents)
  date: dateOnly,                   // "YYYY-MM-DD"
  categoryId: objectId,
  description: z.string().trim().min(1).max(200),
  notes: optionalText(1000),
});

export type CreateExpenseInput = z.input<typeof createExpenseSchema>;   // what the client sends
export type CreateExpenseData = z.output<typeof createExpenseSchema>;   // what the DAL receives
```

- **`z.input` types the action's parameter** and **`z.output` types the DAL function's parameter**. Transforms (trimming, `"12.34"` → cents, empty → `undefined`) happen in between, during `safeParse`. The client never does money or date conversion itself.
- Use **`z.strictObject`**: unknown keys are rejected, so a crafted request can't add `userId`, `_id`, `createdAt` or any other field (auth.md §5.1, mass assignment).
- Schemas **never contain `userId`**. The user always comes from `requireUser()` (auth.md rule 2).
- An action that targets an existing record takes its id inside the same object: `updateExpense({ id, ...fields })`, `deleteExpense({ id })`. The id is an `objectId` field like any other.
- An action with no input (`signOutEverywhereAction()`) takes no parameters.

### 4.2 Allowed value types

Action arguments and results cross the network through React's serialization. Keep inputs to:

- `string`, `number`, `boolean`, `null`
- arrays and plain objects of those

Dates travel as **strings** (`"YYYY-MM-DD"`, matching the `expenses.date` rule in CLAUDE.md), money as **decimal strings** that the schema turns into cents, and ids as **24-character hex strings**. Don't pass `Date` objects, class instances, Mongoose documents or functions. File uploads aren't part of the app. Adding one means updating this doc first, through an approved plan.

### 4.3 Validate anyway

Types disappear at runtime. The action's first step is always:

```ts
const parsed = createExpenseSchema.safeParse(input);
if (!parsed.success) return validationFailed(parsed.error);
```

Use `safeParse`, never `parse`, and never use `input` again after this line: only `parsed.data` goes further (errors-and-validation.md §2).

---

## 5. Server Action anatomy

Every action follows the same steps, in this order:

```ts
// src/app/app/expenses/actions.ts
"use server";

import { updateTag } from "next/cache";

import { runAction } from "@/lib/actions/run-action";
import { createExpenseForCurrentUser, type ExpenseDTO } from "@/lib/data/expenses";
import { createExpenseSchema, type CreateExpenseInput } from "@/lib/validation/expense";
import { success, validationFailed, type ActionResult } from "@/lib/validation/results";

export async function createExpense(input: CreateExpenseInput): Promise<ActionResult<ExpenseDTO>> {
  return runAction("createExpense", async () => {
    // 1. Validate. Nothing else runs on invalid input.
    const parsed = createExpenseSchema.safeParse(input);
    if (!parsed.success) return validationFailed(parsed.error);

    // 2. Write through the DAL: requireUser(), ownership checks, AppError, summaries.
    const { userId, expense } = await createExpenseForCurrentUser(parsed.data);

    // 3. Update caches so the current page re-renders with the change in this response.
    updateTag(`expenses:${userId}`);

    // 4. Return a minimal DTO, never a Mongoose document.
    return success(expense);
  });
}
```

1. **`runAction(name, fn)`** wraps the body. It turns `AppError`s into results, lets `redirect()` / `notFound()` through, and logs anything unexpected with a reference (errors-and-validation.md §4.1).
2. **`safeParse` first.** Work that needs no user data may start alongside `requireUser()` (best-practices.md §1.4), but no data access happens before the user is known.
3. **Identity and ownership live in the DAL.** The DAL function calls `requireUser()` itself, filters every query by `{ _id, userId }`, and checks every reference (an expense's `categoryId` must belong to the same user). An action doesn't need its own `requireUser()` call when the DAL function makes one. It may add one when it needs the `userId` for a cache tag (auth.md §4.3, `requireUser` is deduplicated per request).
4. **Business rules throw `AppError`** in the DAL ("That category name is already in use"). The action doesn't catch them: `runAction` does.
5. **Cache update** after a successful write (§7).
6. **Return** `success(dto)` / `success()`, or call `redirect()` when the mutation changes location (sign-up → `/app`). Results never contain stack traces, raw error messages, other users' data, or anything from `passwordHash` or sessions (errors-and-validation.md §3).

### 5.1 Data-layer rules every write follows

These come from CLAUDE.md and the schemas. They apply inside `src/lib/data/`:

- **Ownership guard:** per-user models use `ownedByUser`. Queries filter on a single top-level `userId`, and aggregates start with `{ $match: { userId } }`. No `bulkWrite` or `Model.collection` for user data. Writes use `$set` from the parsed object only.
- **Money** is whole cents. **Dates** are UTC midnight of the calendar day.
- **Monthly summaries:** expense create, edit and delete call `recordExpenseCreated/Updated/Deleted` after the write. `recordExpenseUpdated` needs the expense as it was before the write. Only `src/lib/data/monthly-summaries.ts` writes summaries.
- **No transactions** (standalone MongoDB): write the primary document first, then the derived data. A failed summary update rebuilds the affected month instead of failing the user's request.
- **Categories:** hard-delete only when no expense uses one, otherwise set `isArchived`.
- **Account lifecycle:** `seedDefaultCategories` at sign-up and `deleteUserAndData` for deletion (`src/lib/data/account.ts`).

---

## 6. Calling actions from the client

### 6.1 Forms

Forms keep their values in **typed state**, build the input object, and call the action in a transition. They don't post `FormData`.

```tsx
"use client";

export function AddExpenseForm({ categories }: { categories: CategoryOption[] }) {
  const [values, setValues] = useState<CreateExpenseInput>(emptyExpense);
  const [result, setResult] = useState<ActionResult<ExpenseDTO>>(idleResult);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Optional instant feedback with the same schema; the server checks again.
    const check = createExpenseSchema.safeParse(values);
    if (!check.success) return setResult(validationFailed(check.error));

    startTransition(async () => {
      const next = await createExpense(values);
      setResult(next);
      if (next.ok) toast.success("Expense added");
    });
  }

  return (
    <Form validationBehavior="aria" validationErrors={result.ok ? {} : result.fieldErrors} onSubmit={handleSubmit}>
      <FormAlert error={result.ok ? undefined : result.formError} />
      <TextField
        name="description"
        value={values.description}
        onChange={(description) => setValues((v) => ({ ...v, description }))}
      >
        …
      </TextField>
      …
      <Button type="submit" isPending={isPending}>Add expense</Button>
    </Form>
  );
}
```

- **Controlled fields** (HeroUI `value` / `onChange`, `selectedKey` / `onSelectionChange`) write into a `useState<…Input>` object, so the compiler checks every field name and type. Keep `name` on each field anyway: HeroUI's `validationErrors` matches errors to fields by name.
- **Submit with `onSubmit` + `preventDefault()`**, not `<form action={serverAction}>` or `formAction`, because those always pass `FormData`. Don't read the form with `new FormData(event.currentTarget)` either.
- **Pending state comes from `useTransition`** (best-practices.md §6.11). Disable the submit button while pending (`isPending`) so a double-click can't send the same create twice.
- **Don't use `useActionState`** for mutations. It is built around the `(prevState, formData)` signature this doc rules out. Keep the result in `useState`, as above.
- The trade-off: without the `<form action>` path, forms don't submit before hydration. This app needs client JavaScript for HeroUI anyway, so that's accepted.

### 6.2 Buttons and other triggers

Non-form mutations (archive, delete in a confirmation dialog, sign out everywhere) call the action from an event handler in `startTransition`, with a typed argument: `archiveCategory({ id })`.

### 6.3 What the client must not do

- **No client-side mutation logic:** no `fetch`, `axios`, or `XMLHttpRequest` calls that write, no `navigator.sendBeacon`, no writes to `localStorage` treated as saved data, no third-party data client that writes directly to a backend.
- **Don't mutate on mount.** Actions run because of a user action, never from `useEffect` on page load. (Next dispatches actions one at a time and would queue them behind each other anyway.)
- **Don't run actions in parallel** with `Promise.all`: Next dispatches them one at a time per client. If several writes belong together, make one action that does them all on the server.
- **Don't patch server data locally after success.** Never splice the returned DTO into a client-side copy of a list. The action's `updateTag` / `refresh` re-renders the page with fresh server data in the same response (§7).
- **Optimistic UI is display-only.** `useOptimistic` may show the expected result while the action runs (for example a row that disappears on delete). React drops it when the transition ends, and the server re-render becomes the truth. On failure, show the error as usual (no error toasts, UI.md).
- **Undo is another mutation.** The "Undo" on a toast (UI.md) calls a Server Action such as `deleteExpense({ id })`. It doesn't restore client state.

---

## 7. Keeping the UI fresh after a write

With Cache Components, cached reads use `"use cache"` + `cacheTag`, and actions invalidate them:

| API | Use it when | Notes |
|---|---|---|
| `updateTag(tag)` | **Default.** The user must see their change right away (read-your-own-writes). | Server Actions only. Expires the tag, re-renders the current route, and sends the new UI in the action's response. |
| `refresh()` | The page's data isn't cached (request-time reads only), but the current route should re-render. | Server Actions only. Doesn't invalidate cached data. |
| `revalidatePath(path)` | Rarely: one route is affected and has no tag. | Invalidates more than tags do. Prefer tags. |
| `revalidateTag(tag, "max")` | Not for user writes. | Stale-while-revalidate: the user would see old data until a later read. |

- **Tags are per user** and hold only the user id: `expenses:${userId}`, `categories:${userId}`, `summaries:${userId}` (auth.md §5.1). Put the tag names in one helper module in `src/lib/data/` when the first cached read is added, so reads and actions can't drift apart.
- **Invalidate everything the write touched.** An expense write changes expenses and that month's summary, so it updates both tags. A category rename changes categories and how expenses display, so it updates both.
- **Call the cache update after the write succeeds** and before returning. A failed write throws first, so nothing is invalidated.
- `redirect()` after a mutation (sign-up) does its own navigation. Call `updateTag` before `redirect` if cached data changed.

---

## 8. Security checklist for every action

Next adds some protections on its own: actions only accept `POST`, the `Origin` header must match the host (CSRF), action ids are encrypted, and request bodies are capped at 1 MB. These don't replace the rules below (Next's server-actions guide, Security).

- **Authenticate inside the action path**, through the DAL's `requireUser()`. That a form only renders on a protected page isn't a security boundary.
- **Authorize every id** with `{ _id, userId }` filters. A foreign or missing id gets the same answer as a missing record (`notFound()` or a generic `AppError`), so nothing reveals that the record exists.
- **Validate every input** with a strict shared schema (§4). Never trust the TypeScript type.
- **Never accept `userId`, roles, prices, totals or any server-derived value from input.** Compute them on the server.
- **Re-authenticate destructive account actions.** Account deletion requires the current password and an email confirmation, and a password change requires the current password (auth.md §6.4).
- **Rate-limit abusable actions** (sign-up today; anything that sends email or is costly later) with `src/lib/auth/rate-limit.ts`.
- **Constrain return values** to what the UI renders (best-practices.md §3.6).
- **Log events, not inputs.** Log action names, user ids and error references, never request bodies, passwords or tokens (SECURITY.md §8).
- **Deployment:** behind a proxy or CDN with a different host, set `experimental.serverActions.allowedOrigins`. With more than one server instance, set a stable `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` in the host's secret store (SECURITY.md). Leave `bodySizeLimit` at its default unless a plan says otherwise.

---

## 9. The one exception: NextAuth sign-in and sign-out

NextAuth v4 has no server-side `signIn`, so creating and ending a session can't be a Server Action. These, and only these, are allowed:

| Allowed | Why |
|---|---|
| `src/app/api/auth/[...nextauth]/route.ts` (`NextAuth(authOptions)` as `GET` / `POST`) | NextAuth's own handler: CSRF token, credentials callback, sign-out, session endpoint. |
| `signIn("credentials", …)` and `signOut(…)` from `next-auth/react` in Client Components | They post to that handler with NextAuth's CSRF protection. |
| Writes inside `authOptions`: `createSessionRecord()` in `authorize`, `deleteSessionRecord()` in `events.signOut`, rate-limit counters | They're part of creating or ending a session (auth.md §6.2, §6.4). |

Limits on the exception:

- **Nothing else goes through it.** Don't add custom routes under `/api/auth`, extra providers' side effects, or any other write to `authOptions` callbacks.
- **Everything else around auth is a Server Action:** sign-up, change password, sign out of all devices, account deletion. Those actions do the database work first, and the client calls `signOut()` afterwards only to clear its cookie (auth.md §6.4).
- **Other route handlers never mutate.** `route.ts` files are allowed only for plain HTTP reads the UI can't do with a Server Component, such as a future CSV export download (routing.md §7). They export `GET` only, and adding one needs an approved plan. `POST`, `PUT`, `PATCH` or `DELETE` handlers are not allowed outside NextAuth's.

Operational scripts (`npm run db:indexes`, `db:rebuild-summaries`, `scripts/seed.ts`) are not part of the app. They run from a terminal and still write through `src/lib/data/` or the documented model APIs, never through the read-only MongoDB MCP server (CLAUDE.md).

---

## 10. Review checklist

- [ ] The write happens in a Server Action in a feature `actions.ts` with `"use server"` at the top. No `route.ts` writes data, and no client code calls `fetch` to write (NextAuth's handler aside, §9).
- [ ] The action takes one typed object (`z.input<typeof schema>`) or no arguments: no `FormData`, no `(prevState, formData)`, no `any`.
- [ ] The schema is a shared `z.strictObject` in `src/lib/validation/` with no `userId`, and the action starts with `safeParse` → `validationFailed`.
- [ ] The body runs inside `runAction`. The DAL calls `requireUser()`, filters by `{ _id, userId }`, checks references, and throws `AppError` for business rules.
- [ ] Expense writes call the matching `recordExpense*` function. Category deletes follow the archive rule.
- [ ] Cached data the write touched is updated with `updateTag` (or `refresh`) after the write succeeds.
- [ ] The result is an `ActionResult` with a minimal DTO and no technical details.
- [ ] The client uses typed state, `onSubmit` + `preventDefault`, and `useTransition`, and disables submit while pending. No `<form action={…}>`, no `new FormData`, no `useActionState`, no local patching of server data.
- [ ] Destructive or abusable actions have re-authentication or rate limiting.
- [ ] `npm run lint` and `npm run build` pass.
