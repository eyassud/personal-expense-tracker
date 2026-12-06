import { z } from "zod";

import { messages } from "./messages";
import { dateOnly, money, objectId, optionalText } from "./primitives";

/**
 * Expense schemas shared by the expense form and the Server Actions
 * (docs/data-mutations.md §4). Isomorphic, strict, and never contain a userId.
 */

const categoryId = z
  .string({ error: messages.category.required })
  .regex(/^[a-f0-9]{24}$/i, { error: messages.category.required });

const description = z
  .string({ error: messages.description.required })
  .trim()
  .min(1, { error: messages.description.required })
  .max(200, { error: messages.description.tooLong });

const expenseFields = {
  amount: money,
  date: dateOnly,
  categoryId,
  description,
  notes: optionalText(1000, messages.notes.tooLong),
};

export const createExpenseSchema = z.strictObject(expenseFields);

export const updateExpenseSchema = z.strictObject({ id: objectId, ...expenseFields });

export const deleteExpenseSchema = z.strictObject({ id: objectId });

/** What the client sends. */
export type CreateExpenseInput = z.input<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.input<typeof updateExpenseSchema>;
export type DeleteExpenseInput = z.input<typeof deleteExpenseSchema>;

/** What the data layer receives (amount in cents, notes undefined when empty). */
export type CreateExpenseData = z.output<typeof createExpenseSchema>;
export type UpdateExpenseData = z.output<typeof updateExpenseSchema>;
export type DeleteExpenseData = z.output<typeof deleteExpenseSchema>;

/**
 * Search params of /app/expenses (docs/routing.md §4.3). Invalid values fall
 * back to the default instead of failing.
 */
export const expensesSearchSchema = z.object({
  cursor: z.string().max(200).optional().catch(undefined),
});
