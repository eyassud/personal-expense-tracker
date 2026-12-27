# Errors and validation

How the app checks input, and what people see when something goes wrong. Zod checks every input, and HeroUI's `Alert` shows every error.

The shared code below is built and used by login and sign-up, except `section-boundary.tsx`. The expense and category examples show the pattern to follow. Written against Next.js 16.5.3, Zod 4 and HeroUI v3.

Related: `docs/data-mutations.md` for the whole path of a change, `docs/auth.md` for access checks, `docs/ui.md` for form layout, `docs/routing.md` for error files and API status codes.

## 1. Rules

1. **Every input is checked with Zod on the server**, even if the browser has already checked it.
2. **Every visible error appears in an `Alert`.** An invalid field also gets a short `FieldError` underneath, so people see where to fix it.
3. **People never see technical details**: no `error.message`, stack traces, error codes, digests, field paths or database wording.
4. **Expected problems are returned. Unexpected ones are thrown.**
5. **Keep what the person typed**, and say what to do next.
6. **Unexpected errors are logged on the server**, without personal data.

## 2. Kinds of error

| Kind | Example | In code | The person sees |
| --- | --- | --- | --- |
| Invalid input | Amount is 0 | Return `fieldErrors` | `Alert` at the top of the form, and `FieldError` on the field |
| Broken business rule | Category name already used | Return `fieldErrors`, or `error` if it is not about one field | The same |
| Wrong login | Wrong password | Return `error` | One `Alert`: "Email or password is incorrect." |
| Not signed in | Session expired | `requireUserId()` redirects | The login page |
| Missing, or someone else's | Old link | `notFound()`, or return `error` from an action | "Not found" page or `Alert`. Never say that it belongs to someone else. |
| Unexpected | Database is down, a bug | Let it throw | `Alert` with **Try again** |

| File | Purpose |
| --- | --- |
| `lib/validation/result.ts` | The result every action returns |
| `lib/validation/<resource>.ts` | Zod schemas, one file per resource |
| `lib/validation/use-form-action.ts` | Submits a form and holds its errors |
| `app/_components/error-alert.tsx` | The only component that shows errors |
| `app/_components/section-boundary.tsx` | Catches a failed section |
| `instrumentation.ts` | Logs unexpected server errors |

## 3. Zod schemas

`lib/validation/expense.ts`:

```ts
import { z } from "zod";

export const expenseSchema = z.object({
  // Major units: 12.57. An empty NumberField is NaN, which fails.
  amount: z
    .number("Enter an amount.")
    .positive("Enter an amount greater than 0."),
  categoryId: z
    .string("Choose a category.")
    .regex(/^[0-9a-f]{24}$/i, "Choose a category."),
  date: z.iso
    .date("Enter a date.")
    .transform((day) => new Date(`${day}T00:00:00Z`)),
  description: z
    .string()
    .trim()
    .max(500, "Use 500 characters or fewer.")
    .optional()
    .transform((text) => text || undefined),
});
```

- **Name keys after the form fields**, so each error finds its field.
- **Write a message for every rule a person can break.** Zod's defaults, such as "Invalid input: expected string, received null", are technical.
- **Use `safeParse`, not `parse`.** `parse` throws, which turns a typing mistake into a crash.
- **Use the parsed `data`, never the original input.** It is trimmed, converted and has unknown fields removed.
- **Give cross-field rules a `path`**, or the error belongs to no field: `.refine(({ from, to }) => from <= to, { path: ["to"], error: "Choose a date after the start date." })`.
- **Derive types from schemas**: `z.input<typeof expenseSchema>` for what a form sends, `z.output` for the parsed data. Do not write the type twice.
- **Do not use `z.coerce`.** Forms send real numbers, and it makes the input type `unknown`.
- **Keep limits equal to the Mongoose model's.** Zod produces the messages; the model is the last safety net. If a Mongoose `ValidationError` ever happens, a schema is missing a rule.
- **Schema files run in the browser too.** Never import database code or secrets into them.
- Do not put `userId` in a schema. It comes from the session.

| Input | Checked in | If invalid |
| --- | --- | --- |
| Form input, a typed object | Server Action | Return `fieldErrors` |
| Action arguments, such as an ID | Server Action | Return `error` |
| `params` | Data function | `notFound()` |
| `searchParams` | Page, with `.catch()` on each field | Use the default. Never show an error. |

## 4. Server Actions

`lib/validation/result.ts`:

```ts
import { z } from "zod";

export type FieldErrors = Record<string, string[]>;

/** `error` is null when the action succeeded. */
export type ActionState = {
  error: string | null;
  fieldErrors?: FieldErrors;
};

export const CHECK_FIELDS = "Check the highlighted fields.";

export function fieldError(name: string, message: string): ActionState {
  return { error: CHECK_FIELDS, fieldErrors: { [name]: [message] } };
}

export function invalidInput(error: z.ZodError): ActionState {
  return {
    error: CHECK_FIELDS,
    fieldErrors: z.flattenError(error).fieldErrors as FieldErrors,
  };
}
```

`app/(signed-in)/categories/actions.ts`:

```ts
"use server";

import { updateTag } from "next/cache";
import { requireUserId } from "@/lib/auth/current-user";
import { createCategory } from "@/lib/data/categories";
import { isDuplicateKey } from "@/lib/db/errors";
import { categorySchema, type CategoryInput } from "@/lib/validation/category";
import {
  fieldError,
  invalidInput,
  type ActionState,
} from "@/lib/validation/result";

export async function addCategory(input: CategoryInput): Promise<ActionState> {
  const userId = await requireUserId();

  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);

  try {
    await createCategory(parsed.data);
  } catch (error) {
    if (isDuplicateKey(error)) {
      return fieldError("name", "You already have a category with this name.");
    }
    throw error; // Unexpected: logged, and shown as a general message.
  }

  updateTag(`categories:${userId}`);
  return { error: null };
}
```

- **Always in this order:** check the user, validate, change data, refresh the cache, return.
- **Catch only errors you can explain, and rethrow the rest.** An empty `catch`, or one that returns `error.message`, hides bugs or leaks details.
- **Let the database settle duplicates.** Checking first leaves a gap in which two requests can both pass.
- **Rules that need data come after parsing.** For an expense, convert `amount` to `amountMinor` using the user's currency, check that the result is at least 1 and within the model's limit, and check that the category is theirs. Return `fieldError(...)` if not.
- `redirect()` and `notFound()` work by throwing. Call them outside `try`.
- Never return the submitted password, or any other input, in the result.

`logIn` in `docs/auth.md` fits this shape: it returns an `ActionState` or redirects.

## 5. Showing errors

### The Alert

`app/_components/error-alert.tsx`. Every error in the app goes through it, so they all look and read the same:

```tsx
"use client";

import { Alert, Button } from "@heroui/react";

type ErrorAlertProps = {
  title: string;
  description?: string;
  onRetry?: () => void;
};

export function ErrorAlert({ title, description, onRetry }: ErrorAlertProps) {
  return (
    <Alert status="danger" role="alert">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        {description ? (
          <Alert.Description>{description}</Alert.Description>
        ) : null}
      </Alert.Content>
      {onRetry ? (
        <Button variant="secondary" onPress={onRetry}>
          Try again
        </Button>
      ) : null}
    </Alert>
  );
}
```

- `role="alert"` makes screen readers announce it. HeroUI's docs do not list a role by default, so always set it.
- It takes text, not an `Error`, so details cannot leak by accident.
- Never use a toast for an error. It disappears before it can be read.
- Do not use `alert()`.

### Forms

`lib/validation/use-form-action.ts`:

```tsx
"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { CHECK_FIELDS, type ActionState } from "./result";

type Options = {
  onSuccess?: () => void;
  /** Shown when the request itself fails, such as when offline. */
  failureMessage?: string;
};

export function useFormAction<Input>(
  // Actions that redirect on success resolve to nothing.
  action: (input: Input) => Promise<ActionState | undefined>,
  {
    onSuccess,
    failureMessage = "Could not save. Check your connection and try again.",
  }: Options = {},
) {
  const [state, setState] = useState<ActionState>({ error: null });
  const [isPending, startTransition] = useTransition();

  function submit(input: Input) {
    // Clear the last error now: after a redirect there is no later chance, and
    // Next.js keeps this form's state while the page is hidden.
    setState({ error: null });
    startTransition(async () => {
      let next: ActionState;
      try {
        next = (await action(input)) ?? { error: null };
      } catch (error) {
        unstable_rethrow(error); // Lets redirects through, such as to /login.
        next = { error: failureMessage };
      }
      startTransition(() => setState(next));
      if (next.error === null) onSuccess?.();
    });
  }

  // The browser stopped the submit because a field is invalid.
  function handleInvalid() {
    setState((current) => ({ ...current, error: CHECK_FIELDS }));
  }

  return { ...state, isPending, submit, handleInvalid };
}
```

```tsx
const [input, setInput] = useState<CategoryInput>(initial);
const { error, fieldErrors, isPending, submit, handleInvalid } = useFormAction(
  addCategory,
  {
    onSuccess: () => {
      setIsOpen(false);
      toast.success("Category added");
    },
  },
);

return (
  <Form
    className="flex flex-col gap-4"
    validationErrors={fieldErrors}
    onInvalid={handleInvalid}
    onSubmit={(event) => {
      event.preventDefault();
      submit(input);
    }}
  >
    {error ? <ErrorAlert title={error} /> : null}
    <TextField
      name="name"
      isRequired
      fullWidth
      value={input.name}
      onChange={(name) => setInput((current) => ({ ...current, name }))}
      validate={validateName}
    >
      <Label>Name</Label>
      <Input />
      <FieldError className="text-danger-soft-foreground" />
    </TextField>
    <Button type="submit" variant="secondary" isPending={isPending}>
      Save category
    </Button>
  </Form>
);
```

What happens on submit:

1. **In the browser:** HeroUI checks the fields. If one is invalid, nothing is sent, the first invalid field gets focus and the `Alert` appears.
2. **On the server:** Zod checks everything again. HeroUI shows each `fieldErrors` message under the field with that `name`, and clears it when the person changes the field.
3. **If the request itself fails**, the `Alert` says so and the form keeps its contents.

- Submit through `onSubmit`, as above, not `action={...}`. A form action sends `FormData`, and React clears the form afterwards, even if it failed.
- Pass `failureMessage` when "Could not save" does not fit, as login does.
- Without `unstable_rethrow`, an expired session would show "Could not save" instead of the login page.

### The same rules in the browser

Browser checks are a convenience; the server decides. Use the same Zod rule in a field's `validate` prop, so the wording matches:

```ts
// lib/validation/validate-with.ts
import type { z } from "zod";

export const validateWith = (schema: z.ZodType) => (value: unknown) =>
  schema.safeParse(value).error?.issues[0]?.message ?? null;

// In the form's file, outside the component:
const validateName = validateWith(categorySchema.shape.name);
```

- This suits text and number fields. Date pickers hold an object, not the text the action receives, so leave their format to the server.
- An empty `Select` or `DatePicker` with `isRequired` shows the browser's own wording. Replace it: `<FieldError>{({ validationDetails, validationErrors }) => validationDetails.valueMissing ? "Choose a category." : validationErrors.join(" ")}</FieldError>`.
- Never check in the browser for things only the server knows, such as whether an email is registered.

## 6. When a page or section fails

`app/_components/section-boundary.tsx`:

```tsx
"use client";

import { catchError, type ErrorInfo } from "next/error";
import { ErrorAlert } from "./error-alert";

function SectionError({ title }: { title: string }, { retry }: ErrorInfo) {
  return <ErrorAlert title={title} onRetry={() => retry()} />;
}

export const SectionBoundary = catchError(SectionError);
```

```tsx
<SectionBoundary title="Could not load your recent expenses.">
  <Suspense fallback={<RecentExpensesSkeleton />}>
    <RecentExpenses />
  </Suspense>
</SectionBoundary>
```

`app/(signed-in)/error.tsx` catches whatever a section did not:

```tsx
"use client";

import { ErrorAlert } from "@/app/_components/error-alert";

export default function PageError({ retry }: { retry: () => void }) {
  return (
    <ErrorAlert
      title="Something went wrong."
      description="Your data is safe. Try again in a moment."
      onRetry={() => retry()}
    />
  );
}
```

- **Wrap each dashboard section**, so one failure does not hide the others.
- `app/global-error.tsx` replaces the root layout. It needs its own `<html>` and `<body>` and must import `globals.css`, or the `Alert` has no styles.
- "Not found" pages use an `Alert` with `status="warning"` and a link back to a useful page.
- Error boundaries catch errors during rendering and in transitions, not in ordinary event handlers. Use `useFormAction`, or catch those yourself.
- "No expenses yet" is not an error. Use `EmptyState` (`docs/ui.md`, section 6).

## 7. Route Handlers

Route Handlers only read (`docs/data-mutations.md`), so they have no request body to check. Check the user first and return `401` with `{ "error": "Unauthorized" }`. Check IDs and search parameters with the same schemas.

Let unexpected errors throw: Next.js logs them and answers `500` without details. Status codes are in `docs/routing.md`, section 9.

## 8. Logging

`instrumentation.ts`, next to `app/`, receives every error the server did not handle:

```ts
import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context,
) => {
  console.error({
    error,
    digest:
      error instanceof Error && "digest" in error ? error.digest : undefined,
    method: request.method,
    route: context.routePath,
    type: context.routeType,
  });
};
```

- **Do not log** `request.headers`, which contain the session cookie, or `request.path`, whose query can contain search text. `context.routePath` is the pattern, such as `/expenses/[id]`.
- **Do not log** form input, passwords or amounts. MongoDB's duplicate-key errors include the value, such as an email address; another reason to catch them.
- **Do not log expected errors.** Invalid input is not a fault, and it buries real ones.
- An error you catch and do not rethrow never reaches `onRequestError`. Log it yourself if it matters.
- In production, Next.js replaces the message of server component errors with a general one before it reaches the browser, and adds a `digest` that matches the log. This is a safety net, not a reason to show `error.message`: errors thrown in the browser keep theirs, and development shows them all.
- `console.error` is enough to start. Replace it with an error-tracking service before launch, so someone is told.

## 9. Writing messages

Say what happened, then what to do. Use sentence case, plain words and no blame.

| Situation | Yes | No |
| --- | --- | --- |
| Missing amount | "Enter an amount." | "Invalid input: expected number" |
| Password too short | "Use at least 15 characters." | "Password validation failed" |
| Duplicate name | "You already have a category with this name." | "E11000 duplicate key error" |
| Already deleted | "This expense no longer exists. Refresh the page." | "404" |
| Save failed | "Could not save. Check your connection and try again." | "Error: fetch failed" |
| Section failed | "Could not load your recent expenses." | "Oops!" |

## 10. Before merging a change

- [ ] Every action uses `safeParse` on its input, after checking the user
- [ ] Every rule a person can break has its own message
- [ ] Field names, schema keys and `fieldErrors` keys match
- [ ] Every error is shown with `ErrorAlert`; invalid fields also have a `FieldError`
- [ ] Nothing shows `error.message`, a digest or a stack trace
- [ ] After a failed submit, everything typed is still there
- [ ] Tried with the network off, and with the database stopped
- [ ] Tried a request that skips the browser checks
- [ ] Logs contain no cookies, passwords or personal data
- [ ] `npm run lint` and `npm run build` pass
