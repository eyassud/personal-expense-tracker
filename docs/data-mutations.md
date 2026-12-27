# Data mutations

How the app creates, changes and deletes data. Every change goes through a Next.js Server Action that takes a typed object and checks it with Zod. Written against Next.js 16.5.3, React 19, Zod 4 and Mongoose 9.

Related: `docs/auth.md` for access checks, `docs/errors-and-validation.md` for schemas, results and error messages, `docs/ui.md` for form layout.

**Status:** login, sign-up and the shared `useFormAction` hook work this way. The expense and category code below is the pattern to follow; it does not exist yet.

## 1. Rules

1. **Only Server Actions change data.** No Route Handler, page, layout or browser code does.
2. **Actions take typed objects, never `FormData`.** The type comes from the Zod schema.
3. **A type is not a check.** Every action also runs `safeParse`, because anyone can send it anything.
4. **`userId` comes from the session**, never from the input.
5. **Actions stay thin.** Database writes live in `lib/data/`.
6. **The server decides, the browser displays.** The browser collects input, calls the action and shows the result.

## 2. The path of a change

```text
Form (browser)           Typed state, instant field messages
  | plain object
Server Action            Check user -> safeParse -> call lib/data -> updateTag -> return
  | parsed data
lib/data/ (server)       Check user -> check linked records -> write, filtered by userId
  |
Mongoose model           Last safety net: limits, required fields, owner filter
```

| File | Holds |
| --- | --- |
| `lib/validation/<resource>.ts` | Schemas and input types. Shared by browser and server. |
| `app/(signed-in)/<resource>/actions.ts` | The resource's actions |
| `lib/data/<resource>.ts` | Its reads and writes, with `import "server-only"` |

### Where changes must not happen

| Not here | Why | Instead |
| --- | --- | --- |
| `POST`, `PATCH`, `PUT` or `DELETE` in `app/api/` | A second way in, with its own checks to forget, and no origin check | A Server Action |
| `fetch`, SWR or similar in the browser, to send a change | The same | Call the action |
| While rendering a page | Prefetching or refreshing would repeat the change | A button that calls an action |
| A `GET` request, such as a link in an email | Mail scanners open links | The link opens a page; its button calls an action |

The one exception is `app/api/auth/[...nextauth]/route.ts`, which NextAuth needs. Our own login, sign-up and logout still go through actions. A webhook, such as one from a payment provider, cannot call an action. If the app ever needs one, agree an exception to rule 1 first.

Reading is the reverse: server components read through `lib/data/`. Do not use an action to fetch data. Next.js sends actions one at a time, so reads would queue behind each other.

## 3. Typed input

`lib/validation/expense.ts`:

```ts
import { z } from "zod";

export const idSchema = z.string().regex(/^[0-9a-f]{24}$/i);

export const expenseSchema = z.object({
  // Major units, as typed: 12.57. An empty NumberField is NaN, which fails.
  amount: z
    .number("Enter an amount.")
    .positive("Enter an amount greater than 0."),
  categoryId: z
    .string("Choose a category.")
    .regex(/^[0-9a-f]{24}$/i, "Choose a category."),
  // A calendar day, not a Date, so time zones cannot move it.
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

/** What the form sends. */
export type ExpenseInput = z.input<typeof expenseSchema>;
/** What the action has after parsing. */
export type ExpenseData = z.output<typeof expenseSchema>;
```

- **Use `z.input` for the action's parameter and `z.output` after parsing.** They differ when a schema transforms: here `date` is a string going in and a `Date` coming out.
- **Do not use `z.coerce`.** It existed to turn `FormData` text into numbers. It makes the input type `unknown`, which removes the type safety, and it accepts `""` as `0`.
- **Send only plain values**: strings, numbers, booleans, `null`, and arrays or objects of them.
- **Send the ID and the change, not the record.** The server reads the rest itself.
- **Never accept** `userId`, totals, timestamps or `amountMinor`. The server works them out.

Why not `FormData`: every value is a string or a file, a misspelled field name compiles, and numbers have to be guessed back from text.

## 4. The action

`app/(signed-in)/expenses/actions.ts`:

```ts
"use server";

import { updateTag } from "next/cache";
import { requireUserId } from "@/lib/auth/current-user";
import * as expenses from "@/lib/data/expenses";
import {
  expenseSchema,
  idSchema,
  type ExpenseInput,
} from "@/lib/validation/expense";
import {
  fieldError,
  invalidInput,
  type ActionState,
} from "@/lib/validation/result";

const GONE: ActionState = {
  error: "This expense no longer exists. Refresh the page.",
};

function toActionState(result: expenses.SaveResult): ActionState {
  switch (result) {
    case "saved":
      return { error: null };
    case "invalid-amount":
      return fieldError("amount", "Enter an amount in the allowed range.");
    case "category-missing":
      return fieldError("categoryId", "Choose another category.");
    case "expense-missing":
      return GONE;
  }
}

export async function addExpense(input: ExpenseInput): Promise<ActionState> {
  const userId = await requireUserId();

  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);

  const result = await expenses.createExpense(parsed.data);
  if (result === "saved") updateTag(`expenses:${userId}`);
  return toActionState(result);
}

export async function editExpense(
  id: string,
  input: ExpenseInput,
): Promise<ActionState> {
  const userId = await requireUserId();

  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return GONE;
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);

  const result = await expenses.updateExpense(parsedId.data, parsed.data);
  if (result === "saved") updateTag(`expenses:${userId}`);
  return toActionState(result);
}

export async function removeExpense(id: string): Promise<ActionState> {
  const userId = await requireUserId();

  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return GONE;

  if (!(await expenses.deleteExpense(parsedId.data))) return GONE;
  updateTag(`expenses:${userId}`);
  return { error: null };
}
```

- **Always in this order:** check the user, parse every argument, change the data, `updateTag`, return.
- **Every export of a `"use server"` file is a public endpoint.** Keep helpers unexported, and never export a function that skips a check.
- **Name actions after what the person does**: `addExpense`, `archiveCategory`. Do not write one `saveExpense(mode)`.
- **Return `ActionState` only**, never the saved document. The updated page arrives in the same response.
- **Return expected problems, throw the rest** (`docs/errors-and-validation.md`, section 4).
- To move to another page after saving, call `updateTag` and then `redirect()`, outside any `try`.

`logOut` takes no input. It can stay as `<Form action={logOut}>`, because it declares no parameter and reads nothing from the form.

## 5. The write

`lib/data/expenses.ts`:

```ts
import "server-only";
import type { Types } from "mongoose";
import { requireUserId } from "@/lib/auth/current-user";
import { connectToDatabase } from "@/lib/db/connect";
import { Category } from "@/lib/db/models/category";
import { Expense } from "@/lib/db/models/expense";
import { User } from "@/lib/db/models/user";
import type { ExpenseData } from "@/lib/validation/expense";

export type SaveResult =
  | "saved"
  | "invalid-amount"
  | "category-missing"
  | "expense-missing";

const MAX_AMOUNT_MINOR = 100_000_000_000; // The same as the model's limit.

/** 12.57 becomes 1257 in USD. Null if it is out of range. */
async function toMinorUnits(userId: Types.ObjectId, amount: number) {
  const user = await User.findOne({ _id: userId })
    .select("currency")
    .orFail()
    .lean();
  const { maximumFractionDigits = 2 } = new Intl.NumberFormat("en", {
    style: "currency",
    currency: user.currency,
  }).resolvedOptions();
  const minor = Math.round(amount * 10 ** maximumFractionDigits);
  return minor >= 1 && minor <= MAX_AMOUNT_MINOR ? minor : null;
}

export async function createExpense(data: ExpenseData): Promise<SaveResult> {
  const userId = await requireUserId();
  await connectToDatabase();

  const { categoryId, date, description } = data;
  const amountMinor = await toMinorUnits(userId, data.amount);
  if (amountMinor === null) return "invalid-amount";
  if (!(await Category.exists({ _id: categoryId, userId, archivedAt: null }))) {
    return "category-missing";
  }

  await Expense.create({ userId, categoryId, amountMinor, date, description });
  return "saved";
}

export async function updateExpense(
  id: string,
  data: ExpenseData,
): Promise<SaveResult> {
  const userId = await requireUserId();
  await connectToDatabase();

  const { categoryId, date, description } = data;
  const amountMinor = await toMinorUnits(userId, data.amount);
  if (amountMinor === null) return "invalid-amount";
  // An expense may keep a category that has since been archived.
  if (!(await Category.exists({ _id: categoryId, userId }))) {
    return "category-missing";
  }

  const fields = { categoryId, amountMinor, date };
  const result = await Expense.updateOne(
    { _id: id, userId },
    description === undefined
      ? { $set: fields, $unset: { description: 1 } }
      : { $set: { ...fields, description } },
  );
  return result.matchedCount === 1 ? "saved" : "expense-missing";
}

export async function deleteExpense(id: string) {
  const userId = await requireUserId();
  await connectToDatabase();
  const result = await Expense.deleteOne({ _id: id, userId });
  return result.deletedCount === 1;
}
```

- **Check the user here too**, even though the action has. The next caller might not.
- **Put `userId` in the filter of every update and delete**, so someone else's record is simply not found.
- **Name each field you write.** Never spread the input into a query or an update.
- **Clear an optional field with `$unset`.** Mongoose silently drops `undefined` from `$set`, so the old text would stay.
- **Use `matchedCount`, not `modifiedCount`**, for updates. Saving without changing anything is still a success.
- **Change values in one operation**, such as `$inc` or `$set`. Reading a record, changing it and saving it back can lose another tab's edit.
- **Let unique indexes settle duplicates.** Catch the error with `isDuplicateKey` from `lib/db/errors.ts`.

### Changes to several records

A crash halfway must not leave half a change. In order of preference:

1. Design it as one write. Totals are calculated from expenses, not stored, for this reason.
2. Undo by hand if a later step fails, as `createAccount` in `lib/auth/sign-up.ts` does.
3. Use a MongoDB transaction. It needs a replica set, which a plain local MongoDB is not, so propose it in a plan first.

## 6. The form

Each field keeps its value in typed state, and the form sends that object. `app/(signed-in)/categories/_components/category-form.tsx`:

```tsx
"use client";

import {
  Button,
  FieldError,
  Form,
  Input,
  Label,
  TextField,
} from "@heroui/react";
import { useState } from "react";
import { ErrorAlert } from "@/app/_components/error-alert";
import { categorySchema, type CategoryInput } from "@/lib/validation/category";
import type { ActionState } from "@/lib/validation/result";
import { useFormAction } from "@/lib/validation/use-form-action";
import { validateWith } from "@/lib/validation/validate-with";

const validateName = validateWith(categorySchema.shape.name);

type CategoryFormProps = {
  initial: CategoryInput;
  action: (input: CategoryInput) => Promise<ActionState>;
  onSuccess: () => void;
};

export function CategoryForm({ initial, action, onSuccess }: CategoryFormProps) {
  const [input, setInput] = useState(initial);
  const { error, fieldErrors, isPending, submit, handleInvalid } =
    useFormAction(action, { onSuccess });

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
        variant="secondary"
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
}
```

The same form adds and edits:

```tsx
<CategoryForm
  initial={{ name: "", color: "#16a34a" }}
  action={addCategory}
  onSuccess={close}
/>

<CategoryForm
  initial={{ name: category.name, color: category.color }}
  action={(input) => editCategory(category.id, input)}
  onSuccess={close}
/>
```

- **Keep `name` on every field**, equal to the schema key. It is how `validationErrors` finds the field; it no longer carries the value.
- **Use `onSubmit`, not `action={...}`**, for forms with input. A form action always receives `FormData`.
- **Do not read values from the DOM**, with `FormData`, `event.currentTarget` or refs.

| Field | State | Empty |
| --- | --- | --- |
| `TextField` | `string` | `""` |
| `NumberField` | `number` | `NaN` |
| `Select` | The selected ID, `string` | `""` |
| `DatePicker` | `CalendarDate`, or `null`. Send `date?.toString() ?? ""`, which gives `"2026-03-14"`. | `null` |

### Buttons without a form

Deleting and archiving use the same hook, so a lost connection is handled the same way:

```tsx
const { error, isPending, submit } = useFormAction(removeExpense, {
  onSuccess: close,
  failureMessage: "Could not delete. Check your connection and try again.",
});

<Button variant="danger" isPending={isPending} onPress={() => submit(expense.id)}>
  Delete
</Button>
```

Show `error` in an `ErrorAlert` inside the dialog. Never call an action from `useEffect`.

## 7. After the change

- **Call `updateTag` with the user's own tag.** The response then carries the updated page, so nothing needs fetching again. It works even if nothing is cached under that tag yet.
- **Update every tag the change can be seen under.** Renaming a category also changes how expenses look: update `categories:${userId}` and `expenses:${userId}`.
- **Do not use `router.refresh()`** or copy server data into state to patch it by hand.
- **Do not use `revalidateTag(tag, "max")`** for a person's own change. They would see the old data first.
- **Do not calculate new totals in the browser.** Wait for the server and show `isPending`. If a screen feels slow, propose React's `useOptimistic` in a plan; it only previews the change and reverts if the action fails.

## 8. Repeated and overlapping changes

| Situation | What happens |
| --- | --- |
| Double click | `isPending` disables the button. Every submit button needs it. |
| The connection drops after sending | The change may have been saved. For anything that adds a record, set `failureMessage` to "Could not confirm the save. Check your expenses before trying again." |
| Editing in two tabs | The last save wins |
| Deleting something already deleted | "This expense no longer exists. Refresh the page." |
| Submitting from a page open during a deployment | The old action may be gone. The person sees `failureMessage`, and reloading fixes it. |

## 9. Before merging a change

- [ ] The change happens in a Server Action, and no Route Handler was added for it
- [ ] The action takes typed input from `z.input`; `FormData` and `z.coerce` appear nowhere
- [ ] It calls `requireUserId()` first, then `safeParse` on every argument, including IDs
- [ ] The write is in `lib/data/`, checks the user and filters by `userId`
- [ ] Linked records belong to the same user
- [ ] `updateTag` covers every place the change is visible
- [ ] The submit button uses `isPending`, and a failed save keeps what was typed
- [ ] Optional fields can be cleared again
- [ ] Tried with another user's ID, a made-up ID and the wrong types
- [ ] `npm run lint` and `npm run build` pass
