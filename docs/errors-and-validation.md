# Errors and Validation

How the app validates input and how it handles and shows errors. Two rules sit above everything else:

1. **Every input is validated with Zod on the server**, using one shared set of schemas. Client-side validation is a convenience. The server is always the authority.
2. **Users see clear, friendly messages, never technical details.** Every visible error banner is a **HeroUI `Alert`**. Field-level problems also show HeroUI **`FieldError`** under the input, so the message is tied to the field for screen readers. Stack traces, raw error messages, database or Zod output, and internal codes never reach the screen.

> Read with: `docs/data-mutations.md` (Server Actions with typed inputs, the only way data changes), `docs/auth.md` (auth errors, enumeration rules, rate limits), `docs/UI.md` (component usage, §7 states), `docs/routing.md` (`error.tsx` / `not-found.tsx` placement, search params), `docs/best-practices.md` (§3.1 actions validate and authorize inside themselves).
>
> Check versions before coding: **Zod 4** (`zod@^4`, currently 4.6.x; v3 APIs such as `.flatten()` and `z.string().email()` are deprecated) and **Next.js 16.5** (`error.tsx` receives `{ error, retry }`; see `node_modules/next/dist/docs/app/getting-started/error-handling.md` and `api-reference/file-conventions/error.md`). Adding `zod` is a dependency change and needs an approved plan (AI-workflow.md).

---

## 1. Kinds of error and how each is handled

| Kind | Examples | Expected? | Handling | What the user sees |
|---|---|---|---|---|
| **Validation** | Amount missing, description too long, invalid date | Yes | Zod `safeParse` → returned as a value | `FieldError` on each field + a danger `Alert` summary at the top of the form |
| **Domain rule** | Duplicate category name, deleting a category in use, rate limit hit, wrong current password | Yes | DAL throws `AppError` with a code and safe message → action returns it as a value | `FieldError` on the related field and/or a form-level `Alert` |
| **Not signed in / session revoked** | Expired or revoked session | Yes | `requireUser()` → `redirect("/sign-in")`. Route handlers → `401` | Sign-in page (a `?reason=` param can show an accent `Alert` explaining why) |
| **Not found / not yours** | Bad id, deleted record, another user's id | Yes | DAL returns `null` → `notFound()` | `not-found.tsx` with an `Alert` (same response for "missing" and "not yours", per auth.md rule 5) |
| **Unexpected** | Database down, bug, unhandled exception | No | Thrown → logged on the server → `error.tsx` boundary, or the action wrapper's generic result | Generic danger `Alert` with **Try again** and a reference code |
| **Client / network** | Offline, request aborted while a Server Action runs | No | The call rejects on the client → caught in the form | Danger `Alert`: "We couldn't reach the server. Check your connection and try again." |

Following the Next.js guidance: **expected errors are return values, not exceptions.** Server Actions never `throw` for validation or domain problems. Unexpected errors are thrown and caught by error boundaries or the action wrapper (§4).

---

## 2. Validation with Zod

### 2.1 Where schemas live

```
src/lib/validation/
  primitives.ts        Shared field schemas: objectId, money, dateOnly, month, email, password, name, text limits
  results.ts           ActionResult type, validationFailed(), AppError, error codes
  messages.ts          User-facing message text for shared rules
  expense.ts           createExpenseSchema, updateExpenseSchema, expenseFiltersSchema (search params)
  category.ts          categoryName, createCategorySchema, renameCategorySchema, categoryIdSchema, categoriesSearchSchema
  account.ts           signUpSchema, signInSchema, changePasswordSchema, deleteAccountSchema, settingsSchema
src/lib/env.ts         Environment variable schemas (server-only), validated on first use
```

- Schemas are **isomorphic**: no `server-only` imports and no database access, so client components can reuse them for instant feedback. (Auth schemas that `docs/auth.md` mentions as `src/lib/auth/schemas.ts` live here in `account.ts`.)
- **One schema per input**, shared by the client form, the Server Action, and any route handler. Never redefine a rule inline.
- Checks that need the database (does the category exist and belong to the user? is the name taken?) run in the DAL **after** Zod, never inside a schema.

### 2.2 Schema rules

1. **Use `z.strictObject({...})`** for every input object. Unknown keys are rejected, so a crafted request can't slip in `userId`, `_id`, timestamps, or extra fields (mass assignment, auth.md §5.1). **Schemas never contain `userId`.** Identity comes from the session.
2. **Use `safeParse`, never `parse`, on user input** in actions and route handlers. `parse` throws, which would turn a normal validation failure into an "unexpected" error. (`parse` is fine where invalid data really is a bug, e.g. `env.ts`.)
3. **Write a friendly message for every rule a user can break**, using Zod 4's `error` option:
   ```ts
   description: z.string().trim()
     .min(1, { error: "Enter a description." })
     .max(200, { error: "Keep the description under 200 characters." }),
   ```
   Raw Zod messages ("Invalid input: expected string, received undefined") must never be shown. Shared rules take their text from `messages.ts`.
4. **Normalize in the schema**: `.trim()` strings, lowercase emails (`z.email().trim().toLowerCase()`), turn empty optional fields into `undefined`, and convert to storage formats with `.transform()` (§2.3). After parsing, the data is ready to store.
5. **Limits match the Mongoose schemas exactly** (description 200, notes 1000, category name 50, user name 100, email 254, amount 1 cent to 1,000,000,000.00). Zod gives the friendly message. Mongoose validators stay as the last line of defense.
6. **Use the current Zod 4 APIs**: top-level formats (`z.email()`, `z.iso.date()`), `z.strictObject`, `z.flattenError(err)` / `z.treeifyError(err)`, and the `error` option. Not the deprecated v3 equivalents.
7. **Types come from schemas**: `z.input<typeof s>` for form values and `z.output<typeof s>` (`z.infer`) for parsed data. Don't hand-write duplicate types.

### 2.3 Shared primitives (behavior to implement)

| Primitive | Accepts | Produces | Notes |
|---|---|---|---|
| `objectId` | 24-character hex string | `string` | Use for every id from params, forms, and search params. Ownership is checked later by the DAL. |
| `money` | `"12.5"`, `"12.50"`, number | **integer cents** (`1250`) | Rejects more than 2 decimals, ≤ 0, and > 1,000,000,000.00. `Math.round(value * 100)`. Amounts are whole cents (CLAUDE.md). |
| `dateOnly` | `YYYY-MM-DD` (`z.iso.date()`) | `Date` at **UTC midnight** | Can't be in the future relative to the user's "today" (checked in the action with the user's timezone, which a schema can't know). |
| `month` | `YYYY-MM` | `string` | Same regex as the `MonthlySummary` schema. |
| `email` | email string | trimmed, lowercased | ≤ 254 characters. |
| `password` | string | unchanged | 12–128 characters, no composition rules (auth.md §6.1). **Never trimmed or transformed.** |
| `currency` / `timezone` | string | unchanged | Checked against `Intl.supportedValuesOf(...)`, the same as the `User` schema. |
| `optionalText(max)` | string or `""` | `string \| undefined` | Empty → `undefined`. |

### 2.4 Reading input

- **Server Actions** receive one plain object typed as `z.input<typeof schema>`, never `FormData` (data-mutations.md §4). The type is erased at runtime, so the action still runs `safeParse(input)` first and uses only `parsed.data` afterwards.
- **Search params** use schemas where every field has `.catch(default)`, so an invalid or unknown value **falls back to the default instead of erroring** (routing.md §4.3).
- **Dynamic params** (`[expenseId]`) go through `objectId.safeParse`. Failure → `notFound()`, the same as a missing record.
- **Route handler query params**: route handlers are `GET`-only reads (data-mutations.md §9), so their input is `request.nextUrl.searchParams`, parsed with `safeParse` (invalid → 400).
- **Environment variables**: `src/lib/env.ts` (`server-only`) parses `process.env` with `safeParse` on first use and caches it: `getDatabaseEnv()` (`MONGODB_URI` as a `mongodb://` URL) and `getAuthEnv()` (`NEXTAUTH_SECRET` at least 32 characters, `NEXTAUTH_URL` as an http(s) URL, `https://` in production). A misconfigured deploy fails on its first database or auth request with a server log naming the variable, never its value, and never on a user's screen. Code calls these getters, not `process.env.X`.

### 2.5 Client-side validation

- Forms use HeroUI `Form` with `validationBehavior="aria"` (UI.md §4.1). Errors don't block typing, and they show after the first submit attempt, then update live.
- For instant feedback, a field's `validate` prop can run the **same Zod schema** for that field (`schema.shape.description.safeParse(value)`) and return its message.
- Native HTML constraints (`isRequired`, `maxLength`, `type="email"`) are fine as hints, but **all rules are enforced again on the server**. A request that skips the client still gets every check.

---

## 3. The Server Action result contract

Every Server Action that takes user input returns one shape:

```ts
// src/lib/validation/results.ts
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | {
      ok: false;
      formError?: { title: string; description?: string; reference?: string };
      fieldErrors?: Record<string, string[]>;   // keys = form field names
    };
```

- **Validation failure:** `validationFailed(error)` returns `{ ok: false, fieldErrors: z.flattenError(error).fieldErrors, formError: { title: "Check the highlighted fields", description: "2 fields need attention." } }`.
- **Domain error:** `AppError` carries a **code** (`"CATEGORY_NAME_TAKEN"`, `"CATEGORY_IN_USE"`, `"RATE_LIMITED"`, `"INVALID_CREDENTIALS"`, `"WRONG_PASSWORD"`), a user-safe message, and optionally the field it belongs to. The wrapper (§4) turns it into `fieldErrors` and/or `formError`.
- **Success:** `{ ok: true, data }`, where `data` is a minimal DTO (best-practices.md §3.6) or `undefined`.
- **Never in a result:** stack traces, `error.message` from caught errors, Mongo error codes or messages, Zod issue objects, user ids of other records, or anything from `passwordHash` / sessions.

Clients call the action with a typed input inside `startTransition` (`useTransition` gives `isPending`), keep the result in state, and pass `fieldErrors` to HeroUI `Form`'s **`validationErrors`** prop. HeroUI then marks those fields invalid and shows each message in that field's `FieldError`.

---

## 4. Server-side error handling

### 4.1 Action wrapper

Every exported Server Action goes through one wrapper so errors are handled the same way everywhere:

```ts
// src/lib/actions/run-action.ts  (server-only)
export async function runAction<T>(name: string, fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (err) {
    unstable_rethrow(err);                       // let redirect() / notFound() through (next/navigation)
    if (err instanceof AppError) return err.toResult();
    const reference = logServerError(err, { action: name }); // full detail to server logs, returns a short id
    return {
      ok: false,
      formError: {
        title: "Something went wrong",
        description: "Your changes weren't saved. Please try again.",
        reference,
      },
    };
  }
}
```

A typical action:

```ts
"use server";
export async function createExpense(input: CreateExpenseInput): Promise<ActionResult<ExpenseDTO>> {
  return runAction("createExpense", async () => {
    const parsed = createExpenseSchema.safeParse(input);
    if (!parsed.success) return validationFailed(parsed.error);
    const { userId, expense } = await createExpenseForCurrentUser(parsed.data); // DAL: requireUser(), ownership, AppError
    updateTag(`expenses:${userId}`);                                             // data-mutations.md §7
    return success(expense);
  });
}
```

Notes:
- **`unstable_rethrow` is required** in any `try/catch` that might catch Next's control-flow errors from `redirect()`, `notFound()`, or `requireUser()`'s redirect. Without it, a redirect would be swallowed and shown as "Something went wrong". (It's marked unstable in Next 16. Check `api-reference/functions/unstable_rethrow.md` when implementing.)
- **Mongo duplicate-key errors (`E11000`)** on known unique indexes (category `nameKey`, user `email`) are turned into `AppError`s in the DAL (`CATEGORY_NAME_TAKEN`). Sign-up uses the generic, non-enumerating message from auth.md §6.1.
- **Summary-update failures** after an expense write follow CLAUDE.md (a failed update rebuilds the month). They don't fail the user's request unless the expense write itself failed.

### 4.2 Server Components and data loading

- **Missing or foreign data:** the DAL returns `null` → the page calls `notFound()`.
- **Unexpected failures:** let them throw. The nearest `error.tsx` boundary renders the fallback. Don't wrap reads in `try/catch` just to render a custom message, unless a part of the page is optional and can show a smaller `Alert` in place without breaking the rest (e.g. "Recent expenses couldn't load"). Use Next's `catchError` (`next/error`) for that kind of component-level boundary.

### 4.3 Route handlers

They return JSON with the right status and a stable shape. They never return an HTML error page or a stack trace:

```json
{ "error": { "code": "VALIDATION_FAILED", "message": "Check the request and try again." } }
```

| Status | When |
|---|---|
| 400 | Invalid query params (Zod validation failed) |
| 401 | No verified user (auth.md §4.4) |
| 404 | Record missing or not owned |
| 429 | Rate limited (with `Retry-After`) |
| 500 | Unexpected: generic message and `reference` only |

### 4.4 Logging

- `logServerError(err, context)` logs the full error (message, stack, cause) with a generated **reference id**, the route or action name, the user id (if known), and a timestamp. It returns the reference so the UI can show it.
- Use Next's **`onRequestError`** in `src/instrumentation.ts` to catch server errors that escape actions (rendering, route handlers) in the same logger. Its `digest` matches `error.digest` in `error.tsx`.
- **Never log** passwords, password hashes, session tokens, `sid`, cookies, full form bodies, or `NEXTAUTH_SECRET` (auth.md §7.3). Log field *names* for validation failures, not their values.
- Validation failures and domain errors are expected. Log them at debug level or count them, not as errors.

---

## 5. Showing errors (HeroUI)

### 5.1 Components

| Where | Component | Rules |
|---|---|---|
| **A specific field** | `FieldError` inside that field's `TextField` / `NumberField` / `Select` / `DatePicker` | Short, specific, actionable ("Enter an amount greater than 0."). Filled from Zod `fieldErrors` via `Form validationErrors`. |
| **Top of a form** (Card, Modal, Sheet, AlertDialog) | `Alert status="danger"` | Shown whenever a submit fails. For validation: title "Check the highlighted fields" + count. For domain/unexpected errors: what happened and what to do. Stays until the next successful submit or until the user edits the related field. |
| **Top of a page** (under the `h1`) | `Alert status="danger"` or `"warning"` | Failures of actions that have no form, e.g. archiving from a `Dropdown` menu ("Couldn't archive “Groceries”. Please try again."). Includes a `CloseButton` to dismiss. |
| **Whole route failed** | `Alert status="danger"` inside a `Card` in `error.tsx` | Generic title, a **Try again** `Button` that calls `retry()`, and the reference. |
| **Not found** | `Alert status="warning"` inside a `Card` in `not-found.tsx` | "We couldn't find that page or item." + a link back to Overview. |
| **Informational notices** | `Alert status="accent"` | Not errors: e.g. "Your password was changed. Sign in again." on `/sign-in?reason=password-changed`. |

**Toasts are for success only** (`toast.success`, optionally with Undo). Errors are never shown as toasts: they disappear on their own, and errors must stay until the user has read and dealt with them.

### 5.2 Alert anatomy

```tsx
<Alert status="danger">
  <Alert.Indicator />
  <Alert.Content>
    <Alert.Title>Your expense wasn't saved</Alert.Title>
    <Alert.Description>
      Something went wrong on our side. Please try again. Reference: 7F3K2Q
    </Alert.Description>
  </Alert.Content>
  <Button size="sm" variant="tertiary" onPress={retry}>Try again</Button>
</Alert>
```

- **Title** says what happened, in plain words. **Description** says what to do next. A **reference** appears only for unexpected errors, labelled "Reference" as a short code. It's for support, not a technical detail.
- **Actions:** an optional `Button` (`size="sm"`, `tertiary`) for the obvious recovery ("Try again", "Clear filters"), and a `CloseButton` for dismissible page-level alerts. Form-level alerts aren't dismissible. They clear when the problem is fixed.
- Status colors: `danger` for errors, `warning` for caution or "couldn't find", `accent` for information, `success` only if a persistent success banner is ever needed (prefer toasts). **No custom styling.** Use the statuses as provided (UI.md §1.1).

### 5.3 Accessibility

- **Announce errors:** form-level and page-level alerts render in a live region (`role="alert"`, assertive) so screen readers announce them when they appear. When implementing, check whether HeroUI `Alert` forwards `role`. If it doesn't, put it in a plain `<div role="alert">` with no styling.
- **Focus:** on a failed submit, move focus to the **first invalid field** (UI.md §7.1). The alert above the form gives the summary. For unexpected errors with no invalid field, focus the alert's action button.
- **Link fields and messages:** `FieldError` is tied to its input automatically (React Aria sets `aria-invalid` / `aria-describedby`). Never show field errors only in the summary.
- **Not just color:** every alert has an indicator icon and a text title. Field errors are text, not only a red border.
- **Persistent:** no error auto-dismisses. Keep the user's input on failure. Never clear the form after an error.

### 5.4 Writing messages

| Do | Don't |
|---|---|
| "Enter an amount greater than 0." | "Number must be greater than 0" / "Invalid input" |
| "Keep the description under 200 characters." | "String must contain at most 200 character(s)" |
| "You already have a category called “Groceries”." | "E11000 duplicate key error collection: categories" |
| "Email or password is incorrect." | "User not found" / "Wrong password" (reveals which, auth.md §6.2) |
| "Too many attempts. Try again in a few minutes." | "429 Too Many Requests" |
| "Something went wrong. Your changes weren't saved. Please try again." | `error.message`, stack traces, "TypeError: Cannot read properties of undefined" |
| "We couldn't reach the server. Check your connection and try again." | "Failed to fetch" / "NetworkError when attempting to fetch resource" |

- Sentence case, second person, no blame ("Enter…", not "You failed to enter…"), no exclamation marks, no jargon (no "invalid", "null", "request", "server error").
- Messages describe the field's rule using the user's terms and currency ("Enter an amount up to $1,000,000,000.00").

---

## 6. Error boundaries

| File | Behavior |
|---|---|
| `src/app/app/error.tsx` | `"use client"`. Props `{ error, retry }` (`error` is `unknown`). Renders a `Card` with `Alert status="danger"`: "Something went wrong" / "This page couldn't load. Please try again." Includes a **Try again** button calling `retry()`, and `Reference: <error.digest>` when `error instanceof Error && error.digest`. **Never renders `error.message`.** In production Next replaces server error messages anyway, but client errors pass through unchanged. |
| `src/app/global-error.tsx` | Same content. It replaces the root layout, so it renders its own `<html>`/`<body>`, **imports `./globals.css`** so HeroUI styles load, and uses React's `<title>` instead of `metadata`. It doesn't inherit the app's theme class (it follows the OS color scheme), which is acceptable. |
| `src/app/not-found.tsx`, `src/app/app/not-found.tsx` | `Alert status="warning"`: "We couldn't find that page or item." with a link back (routing.md §6). Used for missing and foreign records alike. |
| Component-level | `catchError` from `next/error` for optional regions that should fail on their own (§4.2). Same `Alert` pattern, smaller copy. |

`retry()` re-fetches and re-renders the segment. Use it rather than `reset()` (which only re-renders without fetching), per the Next 16 docs.

---

## 7. Checklist

- [ ] Every input (Server Action input, search param, dynamic param, route handler query, env var) is parsed by a shared Zod schema in `src/lib/validation/` (env: `src/lib/env.ts`).
- [ ] Objects use `z.strictObject` with no `userId`. User input uses `safeParse`. Every breakable rule has a friendly `error` message.
- [ ] Limits match Mongoose. Money becomes integer cents, dates become UTC midnight.
- [ ] Server Actions return `ActionResult` through `runAction`, with `unstable_rethrow` in place. No validation or domain error is thrown to the client.
- [ ] Field errors appear in `FieldError` (via `Form validationErrors`) **and** there's a danger `Alert` summary at the top of the form.
- [ ] Every visible error banner is a HeroUI `Alert`. No error toasts. No `error.message`, stack, Mongo, or Zod text on screen.
- [ ] Alerts are announced (`role="alert"`), focus moves to the first invalid field, and input is kept after failure.
- [ ] Unexpected errors are logged with a reference that matches the UI, and nothing sensitive is logged.
- [ ] `error.tsx` uses `retry()`, `global-error.tsx` imports `globals.css`, and not-found handles foreign ids too.
