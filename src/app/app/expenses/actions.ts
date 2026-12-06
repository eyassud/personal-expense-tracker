"use server";

import { refresh } from "next/cache";

import { runAction } from "@/lib/actions/run-action";
import {
  createExpense,
  deleteExpense,
  updateExpense,
  type ExpenseDTO,
} from "@/lib/data/expenses";
import {
  createExpenseSchema,
  deleteExpenseSchema,
  updateExpenseSchema,
  type CreateExpenseInput,
  type DeleteExpenseInput,
  type UpdateExpenseInput,
} from "@/lib/validation/expense";
import { success, validationFailed, type ActionResult } from "@/lib/validation/results";

/**
 * Expense mutations (docs/data-mutations.md §5). The data layer finds the user
 * and checks ownership. Expense reads aren't cached yet, so refresh() re-renders
 * the current page with fresh data in the same response (data-fetching.md §6).
 */

export async function createExpenseAction(
  input: CreateExpenseInput,
): Promise<ActionResult<ExpenseDTO>> {
  return runAction("createExpense", async () => {
    const parsed = createExpenseSchema.safeParse(input);
    if (!parsed.success) return validationFailed(parsed.error);
    const expense = await createExpense(parsed.data);
    refresh();
    return success(expense);
  });
}

export async function updateExpenseAction(
  input: UpdateExpenseInput,
): Promise<ActionResult<ExpenseDTO>> {
  return runAction("updateExpense", async () => {
    const parsed = updateExpenseSchema.safeParse(input);
    if (!parsed.success) return validationFailed(parsed.error);
    const expense = await updateExpense(parsed.data);
    refresh();
    return success(expense);
  });
}

export async function deleteExpenseAction(input: DeleteExpenseInput): Promise<ActionResult> {
  return runAction("deleteExpense", async () => {
    const parsed = deleteExpenseSchema.safeParse(input);
    if (!parsed.success) return validationFailed(parsed.error);
    await deleteExpense(parsed.data);
    refresh();
    return success();
  });
}
