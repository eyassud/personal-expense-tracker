import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createExpense, deleteExpense, updateExpense } from "@/lib/data/expenses";
import { logServerError } from "@/lib/log";
import { messages } from "@/lib/validation/messages";
import { AppError } from "@/lib/validation/results";

import { createExpenseAction, deleteExpenseAction, updateExpenseAction } from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/log", () => ({ logServerError: vi.fn(), logEvent: vi.fn() }));
vi.mock("@/lib/data/expenses", () => ({
  createExpense: vi.fn(),
  updateExpense: vi.fn(),
  deleteExpense: vi.fn(),
}));

const EXPENSE_ID = "64b7f0c2a1b2c3d4e5f60720";
const CATEGORY_ID = "64b7f0c2a1b2c3d4e5f60730";

const input = {
  amount: "12.34",
  date: "2026-12-06",
  categoryId: CATEGORY_ID,
  description: "  Lunch ",
  notes: "",
};

const parsed = {
  amount: 1234,
  date: "2026-12-06",
  categoryId: CATEGORY_ID,
  description: "Lunch",
  notes: undefined,
};

const dto = {
  id: EXPENSE_ID,
  date: "2026-12-06",
  amount: 1234,
  description: "Lunch",
  notes: null,
  categoryId: CATEGORY_ID,
};

const order = (fn: unknown) => vi.mocked(fn as () => void).mock.invocationCallOrder[0];

const categoryUnavailable = () =>
  new AppError("CATEGORY_UNAVAILABLE", {
    title: messages.form.checkFields,
    description: messages.category.unavailable,
    field: "categoryId",
  });

beforeEach(() => {
  vi.mocked(logServerError).mockReturnValue("REF123");
  vi.mocked(createExpense).mockResolvedValue(dto);
  vi.mocked(updateExpense).mockResolvedValue(dto);
  vi.mocked(deleteExpense).mockResolvedValue(undefined);
});

describe("createExpenseAction", () => {
  it("returns field errors for invalid input without calling the data layer", async () => {
    const result = await createExpenseAction({ ...input, amount: "" });
    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { amount: [messages.amount.required] },
      formError: { title: messages.form.checkFields },
    });
    expect(createExpense).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("rejects a userId smuggled into the input", async () => {
    const result = await createExpenseAction({ ...input, userId: "x" } as never);
    expect(result.ok).toBe(false);
    expect(createExpense).not.toHaveBeenCalled();
  });

  it("passes the parsed data to the data layer, refreshes, and returns the expense", async () => {
    await expect(createExpenseAction(input)).resolves.toEqual({ ok: true, data: dto });
    expect(createExpense).toHaveBeenCalledWith(parsed);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(order(refresh)).toBeGreaterThan(order(createExpense));
  });

  it("turns a domain error into a field error without refreshing or logging", async () => {
    vi.mocked(createExpense).mockRejectedValue(categoryUnavailable());
    await expect(createExpenseAction(input)).resolves.toEqual({
      ok: false,
      formError: {
        title: messages.form.checkFields,
        description: messages.category.unavailable,
      },
      fieldErrors: { categoryId: [messages.category.unavailable] },
    });
    expect(refresh).not.toHaveBeenCalled();
    expect(logServerError).not.toHaveBeenCalled();
  });

  it("rethrows the sign-in redirect for a signed-out user", async () => {
    vi.mocked(createExpense).mockImplementation(async () => redirect("/sign-in"));
    await expect(createExpenseAction(input)).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT"),
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("logs an unexpected error and returns a generic message with a reference", async () => {
    const error = new Error("E11000 duplicate key: mongodb://admin:pw@db/internal");
    vi.mocked(createExpense).mockRejectedValue(error);

    const result = await createExpenseAction(input);
    expect(logServerError).toHaveBeenCalledWith(error, { action: "createExpense" });
    expect(result).toEqual({
      ok: false,
      formError: {
        title: messages.form.unexpectedTitle,
        description: messages.form.unexpectedDescription,
        reference: "REF123",
      },
    });
    expect(JSON.stringify(result)).not.toContain("E11000");
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("updateExpenseAction", () => {
  it("returns field errors for an invalid id without calling the data layer", async () => {
    const result = await updateExpenseAction({ ...input, id: "nope" });
    expect(result).toMatchObject({ ok: false, fieldErrors: { id: [expect.any(String)] } });
    expect(updateExpense).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("passes the parsed data to the data layer, refreshes, and returns the expense", async () => {
    await expect(updateExpenseAction({ ...input, id: EXPENSE_ID })).resolves.toEqual({
      ok: true,
      data: dto,
    });
    expect(updateExpense).toHaveBeenCalledWith({ id: EXPENSE_ID, ...parsed });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(order(refresh)).toBeGreaterThan(order(updateExpense));
  });

  it("turns a not-found error into a form error without refreshing", async () => {
    vi.mocked(updateExpense).mockRejectedValue(
      new AppError("EXPENSE_NOT_FOUND", { title: "This expense no longer exists" }),
    );
    const result = await updateExpenseAction({ ...input, id: EXPENSE_ID });
    expect(result).toMatchObject({
      ok: false,
      formError: { title: "This expense no longer exists" },
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("logs an unexpected error under the action's name", async () => {
    const error = new Error("boom");
    vi.mocked(updateExpense).mockRejectedValue(error);
    const result = await updateExpenseAction({ ...input, id: EXPENSE_ID });
    expect(logServerError).toHaveBeenCalledWith(error, { action: "updateExpense" });
    expect(result).toMatchObject({ ok: false, formError: { reference: "REF123" } });
  });
});

describe("deleteExpenseAction", () => {
  it("returns a validation failure for an invalid id without calling the data layer", async () => {
    const result = await deleteExpenseAction({ id: "nope" });
    expect(result.ok).toBe(false);
    expect(deleteExpense).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("rejects extra keys", async () => {
    const result = await deleteExpenseAction({ id: EXPENSE_ID, userId: "x" } as never);
    expect(result.ok).toBe(false);
    expect(deleteExpense).not.toHaveBeenCalled();
  });

  it("deletes, refreshes, and returns success without data", async () => {
    await expect(deleteExpenseAction({ id: EXPENSE_ID })).resolves.toEqual({
      ok: true,
      data: undefined,
    });
    expect(deleteExpense).toHaveBeenCalledWith({ id: EXPENSE_ID });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(order(refresh)).toBeGreaterThan(order(deleteExpense));
  });

  it("turns a not-found error into a result without refreshing", async () => {
    vi.mocked(deleteExpense).mockRejectedValue(
      new AppError("EXPENSE_NOT_FOUND", { title: "This expense no longer exists" }),
    );
    const result = await deleteExpenseAction({ id: EXPENSE_ID });
    expect(result).toMatchObject({ ok: false, formError: { title: "This expense no longer exists" } });
    expect(refresh).not.toHaveBeenCalled();
  });
});
