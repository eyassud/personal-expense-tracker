import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requireUser } from "@/lib/auth/session";
import { getUserPreferences } from "@/lib/data/auth";
import {
  recordExpenseCreated,
  recordExpenseDeleted,
  recordExpenseUpdated,
} from "@/lib/data/monthly-summaries";
import { connectDB } from "@/lib/db/connect";
import { CategoryModel, ExpenseModel } from "@/lib/db/models";
import { messages } from "@/lib/validation/messages";
import { AppError } from "@/lib/validation/results";

vi.mock("@/lib/auth/session", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/data/auth", () => ({ getUserPreferences: vi.fn() }));
vi.mock("@/lib/data/monthly-summaries", () => ({
  recordExpenseCreated: vi.fn(),
  recordExpenseUpdated: vi.fn(),
  recordExpenseDeleted: vi.fn(),
}));
vi.mock("@/lib/db/connect", () => ({ connectDB: vi.fn() }));
vi.mock("@/lib/db/models", () => ({
  ExpenseModel: {
    find: vi.fn(),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    findOneAndDelete: vi.fn(),
    create: vi.fn(),
  },
  CategoryModel: { findOne: vi.fn() },
}));

const { EXPENSES_PAGE_SIZE, createExpense, deleteExpense, listExpenses, updateExpense } =
  await import("./expenses");

const USER_ID = "64b7f0c2a1b2c3d4e5f60718";
const EXPENSE_ID = "64b7f0c2a1b2c3d4e5f60720";
const CATEGORY_ID = "64b7f0c2a1b2c3d4e5f60730";
const OTHER_CATEGORY_ID = "64b7f0c2a1b2c3d4e5f60731";
const DTO_FIELDS = { _id: 1, date: 1, amount: 1, description: 1, notes: 1, categoryId: 1 };

const expenses = vi.mocked(ExpenseModel);
const categories = vi.mocked(CategoryModel);

// ---------------------------------------------------------------------------
// Helpers

function id(n: number): string {
  return `64b7f0c2a1b2c3d4e5f6${n.toString(16).padStart(4, "0")}`;
}

/** n expense documents, newest first, one per day going back from 2026-12-06. */
function makeDocs(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    _id: id(1000 - i),
    date: new Date(Date.UTC(2026, 11, 6 - i)),
    amount: 100 + i,
    description: `Expense ${i}`,
    categoryId: CATEGORY_ID,
  }));
}

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function decode(cursor: string | null): unknown {
  return cursor ? JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) : null;
}

/** ExpenseModel.find(...).sort(...).limit(...).lean() resolving to `docs`. */
function findReturns(docs: unknown[]) {
  const lean = vi.fn().mockResolvedValue(docs);
  const limit = vi.fn().mockReturnValue({ lean });
  const sort = vi.fn().mockReturnValue({ limit });
  expenses.find.mockReturnValue({ sort } as never);
  return { sort, limit };
}

function categoryReturns(category: unknown) {
  categories.findOne.mockReturnValue({ lean: vi.fn().mockResolvedValue(category) } as never);
}

function expenseFindOneReturns(doc: unknown) {
  expenses.findOne.mockReturnValue({ lean: vi.fn().mockResolvedValue(doc) } as never);
}

function findOneAndUpdateReturns(doc: unknown) {
  const select = vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(doc) });
  expenses.findOneAndUpdate.mockReturnValue({ select } as never);
  return select;
}

function findOneAndDeleteReturns(doc: unknown) {
  const select = vi.fn().mockReturnValue({ lean: vi.fn().mockResolvedValue(doc) });
  expenses.findOneAndDelete.mockReturnValue({ select } as never);
  return select;
}

async function expectAppError(promise: Promise<unknown>, code: string, field?: string) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).code).toBe(code);
  if (field) expect((error as AppError).field).toBe(field);
  return error as AppError;
}

const order = (fn: unknown) => vi.mocked(fn as () => void).mock.invocationCallOrder[0];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-06T12:00:00Z"));
  vi.mocked(requireUser).mockResolvedValue({ userId: USER_ID });
  vi.mocked(getUserPreferences).mockResolvedValue({ currency: "USD", timezone: "UTC" });
});

afterEach(() => {
  vi.useRealTimers();
});

// ---------------------------------------------------------------------------
// listExpenses

describe("listExpenses: first page", () => {
  it("queries the user's newest expenses, one more than a page", async () => {
    const { sort, limit } = findReturns([]);
    await listExpenses({});
    expect(connectDB).toHaveBeenCalled();
    expect(expenses.find).toHaveBeenCalledWith({ userId: USER_ID }, DTO_FIELDS);
    expect(sort).toHaveBeenCalledWith({ date: -1, _id: -1 });
    expect(limit).toHaveBeenCalledWith(EXPENSES_PAGE_SIZE + 1);
    expect(EXPENSES_PAGE_SIZE).toBe(25);
  });

  it.each([
    ["an empty string", ""],
    ["garbage", "!!!not-base64!!!"],
    ["base64 that isn't JSON", Buffer.from("hello").toString("base64url")],
    ["the wrong shape", encode({ foo: "bar" })],
    ["an extra key", encode({ dir: "next", date: "2026-12-01", id: id(1), userId: USER_ID })],
    ["a bad direction", encode({ dir: "up", date: "2026-12-01", id: id(1) })],
    ["a bad id", encode({ dir: "next", date: "2026-12-01", id: "nope" })],
    ["a badly formatted date", encode({ dir: "next", date: "2026-12-1", id: id(1) })],
  ])("treats a cursor with %s as the first page", async (_label, cursor) => {
    findReturns([]);
    await listExpenses({ cursor });
    expect(expenses.find).toHaveBeenCalledWith({ userId: USER_ID }, DTO_FIELDS);
  });

  it("returns 25 items and a cursor to older rows when there are more", async () => {
    const docs = makeDocs(26);
    findReturns(docs);
    const page = await listExpenses({});
    expect(page.items).toHaveLength(25);
    expect(page.prevCursor).toBeNull();
    expect(decode(page.nextCursor)).toEqual({ dir: "next", date: "2026-11-12", id: docs[24]._id });
  });

  it("has no next cursor when everything fits on one page", async () => {
    findReturns(makeDocs(25));
    const page = await listExpenses({});
    expect(page.items).toHaveLength(25);
    expect(page.nextCursor).toBeNull();
    expect(page.prevCursor).toBeNull();
  });

  it("maps documents to DTOs with string ids, calendar-day dates and null notes", async () => {
    findReturns([
      {
        _id: { toString: () => EXPENSE_ID },
        userId: USER_ID,
        date: new Date("2026-12-06T00:00:00.000Z"),
        amount: 1234,
        description: "Lunch",
        categoryId: { toString: () => CATEGORY_ID },
      },
      {
        _id: id(2),
        date: new Date("2026-12-05T00:00:00.000Z"),
        amount: 1,
        description: "Gum",
        notes: "mint",
        categoryId: CATEGORY_ID,
      },
    ]);
    const page = await listExpenses({});
    expect(page.items).toEqual([
      {
        id: EXPENSE_ID,
        date: "2026-12-06",
        amount: 1234,
        description: "Lunch",
        notes: null,
        categoryId: CATEGORY_ID,
      },
      {
        id: id(2),
        date: "2026-12-05",
        amount: 1,
        description: "Gum",
        notes: "mint",
        categoryId: CATEGORY_ID,
      },
    ]);
    expect(page.items[0]).not.toHaveProperty("userId");
  });

  it("returns an empty page when the user has no expenses", async () => {
    findReturns([]);
    await expect(listExpenses({})).resolves.toEqual({
      items: [],
      prevCursor: null,
      nextCursor: null,
    });
  });
});

describe("listExpenses: older page (dir next)", () => {
  const boundary = { dir: "next", date: "2026-11-12", id: id(500) };

  it("queries rows older than the boundary, scoped to the user", async () => {
    const { sort, limit } = findReturns([]);
    await listExpenses({ cursor: encode(boundary) });
    const date = new Date("2026-11-12T00:00:00.000Z");
    expect(expenses.find).toHaveBeenCalledWith(
      {
        userId: USER_ID,
        $or: [{ date: { $lt: date } }, { date, _id: { $lt: boundary.id } }],
      },
      DTO_FIELDS,
    );
    expect(sort).toHaveBeenCalledWith({ date: -1, _id: -1 });
    expect(limit).toHaveBeenCalledWith(26);
  });

  it("links back to newer rows and on to older ones when there are more", async () => {
    const docs = makeDocs(26);
    findReturns(docs);
    const page = await listExpenses({ cursor: encode(boundary) });
    expect(page.items).toHaveLength(25);
    expect(decode(page.prevCursor)).toEqual({ dir: "prev", date: "2026-12-06", id: docs[0]._id });
    expect(decode(page.nextCursor)).toEqual({ dir: "next", date: "2026-11-12", id: docs[24]._id });
  });

  it("has no next cursor on the oldest page", async () => {
    findReturns(makeDocs(3));
    const page = await listExpenses({ cursor: encode(boundary) });
    expect(page.prevCursor).not.toBeNull();
    expect(page.nextCursor).toBeNull();
  });

  it("returns no cursors when nothing is older", async () => {
    findReturns([]);
    const page = await listExpenses({ cursor: encode(boundary) });
    expect(page).toEqual({ items: [], prevCursor: null, nextCursor: null });
  });

  // Suspected bug: cursorSchema (expenses.ts:93) only regex-checks the date, so an
  // impossible day decodes, becomes an Invalid Date (expenses.ts:137) and is sent
  // to the query instead of falling back to the first page (expenses.ts:88-89).
  it.fails("treats a cursor with an impossible date as the first page", async () => {
    findReturns([]);
    await listExpenses({ cursor: encode({ dir: "next", date: "2026-13-45", id: id(1) }) });
    expect(expenses.find).toHaveBeenCalledWith({ userId: USER_ID }, DTO_FIELDS);
  });
});

describe("listExpenses: newer page (dir prev)", () => {
  const boundary = { dir: "prev", date: "2026-11-12", id: id(500) };

  it("queries rows newer than the boundary in ascending order", async () => {
    const { sort, limit } = findReturns([]);
    await listExpenses({ cursor: encode(boundary) });
    const date = new Date("2026-11-12T00:00:00.000Z");
    expect(expenses.find).toHaveBeenCalledWith(
      {
        userId: USER_ID,
        $or: [{ date: { $gt: date } }, { date, _id: { $gt: boundary.id } }],
      },
      DTO_FIELDS,
    );
    expect(sort).toHaveBeenCalledWith({ date: 1, _id: 1 });
    expect(limit).toHaveBeenCalledWith(26);
  });

  it("returns items newest first, with both cursors when there are more newer rows", async () => {
    const ascending = makeDocs(26).reverse();
    findReturns(ascending);
    const page = await listExpenses({ cursor: encode(boundary) });
    expect(page.items).toHaveLength(25);
    // The first 25 ascending rows, flipped.
    expect(page.items[0].id).toBe(ascending[24]._id);
    expect(page.items[24].id).toBe(ascending[0]._id);
    expect(decode(page.prevCursor)).toEqual({
      dir: "prev",
      date: page.items[0].date,
      id: page.items[0].id,
    });
    expect(decode(page.nextCursor)).toEqual({
      dir: "next",
      date: page.items[24].date,
      id: page.items[24].id,
    });
  });

  it("has no prev cursor on the newest page", async () => {
    findReturns(makeDocs(3).reverse());
    const page = await listExpenses({ cursor: encode(boundary) });
    expect(page.items.map((item) => item.date)).toEqual(["2026-12-06", "2026-12-05", "2026-12-04"]);
    expect(page.prevCursor).toBeNull();
    expect(page.nextCursor).not.toBeNull();
  });

  it("accepts a cursor it produced itself", async () => {
    findReturns(makeDocs(26));
    const first = await listExpenses({});
    findReturns(makeDocs(3));
    await listExpenses({ cursor: first.nextCursor! });
    expect(expenses.find).toHaveBeenLastCalledWith(
      expect.objectContaining({ userId: USER_ID, $or: expect.any(Array) }),
      DTO_FIELDS,
    );
  });
});

// ---------------------------------------------------------------------------
// createExpense

describe("createExpense", () => {
  const data = {
    amount: 1234,
    date: "2026-12-06",
    categoryId: CATEGORY_ID,
    description: "Lunch",
    notes: undefined,
  };

  function createReturns() {
    expenses.create.mockImplementation((async (fields: Record<string, unknown>) => ({
      _id: EXPENSE_ID,
      ...fields,
    })) as never);
  }

  it("checks the category belongs to the user, then creates the expense at UTC midnight", async () => {
    categoryReturns({ isArchived: false });
    createReturns();

    await createExpense(data);
    expect(categories.findOne).toHaveBeenCalledWith(
      { _id: CATEGORY_ID, userId: USER_ID },
      { isArchived: 1 },
    );
    expect(expenses.create).toHaveBeenCalledWith({
      userId: USER_ID,
      categoryId: CATEGORY_ID,
      amount: 1234,
      date: new Date("2026-12-06T00:00:00.000Z"),
      description: "Lunch",
      notes: undefined,
    });
  });

  it("records the expense in the monthly summary after the write", async () => {
    categoryReturns({ isArchived: false });
    createReturns();

    await createExpense(data);
    expect(recordExpenseCreated).toHaveBeenCalledWith({
      userId: USER_ID,
      categoryId: CATEGORY_ID,
      amount: 1234,
      date: new Date("2026-12-06T00:00:00.000Z"),
    });
    expect(order(recordExpenseCreated)).toBeGreaterThan(order(expenses.create));
  });

  it("returns the DTO, with missing notes as null", async () => {
    categoryReturns({ isArchived: false });
    createReturns();
    await expect(createExpense(data)).resolves.toEqual({
      id: EXPENSE_ID,
      date: "2026-12-06",
      amount: 1234,
      description: "Lunch",
      notes: null,
      categoryId: CATEGORY_ID,
    });
  });

  it("keeps notes when given", async () => {
    categoryReturns({ isArchived: false });
    createReturns();
    const dto = await createExpense({ ...data, notes: "with the team" });
    expect(dto.notes).toBe("with the team");
  });

  it("rejects a date after today with a friendly error on the date field", async () => {
    categoryReturns({ isArchived: false });
    const error = await expectAppError(
      createExpense({ ...data, date: "2026-12-07" }),
      "DATE_IN_FUTURE",
      "date",
    );
    expect(error.description).toBe(messages.date.future);
    expect(expenses.create).not.toHaveBeenCalled();
    expect(recordExpenseCreated).not.toHaveBeenCalled();
  });

  it("accepts tomorrow's UTC date when it is already today in the user's time zone", async () => {
    vi.mocked(getUserPreferences).mockResolvedValue({
      currency: "USD",
      timezone: "Pacific/Kiritimati",
    });
    categoryReturns({ isArchived: false });
    createReturns();
    await expect(createExpense({ ...data, date: "2026-12-07" })).resolves.toMatchObject({
      date: "2026-12-07",
    });
  });

  it("rejects today's UTC date when it is still yesterday in the user's time zone", async () => {
    vi.setSystemTime(new Date("2026-12-07T05:00:00Z"));
    vi.mocked(getUserPreferences).mockResolvedValue({
      currency: "USD",
      timezone: "America/Los_Angeles",
    });
    categoryReturns({ isArchived: false });
    await expectAppError(createExpense({ ...data, date: "2026-12-07" }), "DATE_IN_FUTURE", "date");
  });

  it.each([
    ["missing or another user's", null],
    ["archived", { isArchived: true }],
  ])("rejects a %s category on the categoryId field", async (_label, category) => {
    categoryReturns(category);
    const error = await expectAppError(
      createExpense(data),
      "CATEGORY_UNAVAILABLE",
      "categoryId",
    );
    expect(error.description).toBe(messages.category.unavailable);
    expect(expenses.create).not.toHaveBeenCalled();
    expect(recordExpenseCreated).not.toHaveBeenCalled();
  });

  it("propagates a failed write without touching the summary", async () => {
    categoryReturns({ isArchived: false });
    expenses.create.mockRejectedValue(new Error("db down"));
    await expect(createExpense(data)).rejects.toThrow("db down");
    expect(recordExpenseCreated).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// updateExpense

describe("updateExpense", () => {
  const before = {
    _id: EXPENSE_ID,
    date: new Date("2026-11-01T00:00:00.000Z"),
    amount: 500,
    description: "Old",
    notes: "old notes",
    categoryId: CATEGORY_ID,
  };
  const data = {
    id: EXPENSE_ID,
    amount: 1234,
    date: "2026-12-06",
    categoryId: OTHER_CATEGORY_ID,
    description: "Lunch",
    notes: "with the team" as string | undefined,
  };
  const after = {
    _id: EXPENSE_ID,
    date: new Date("2026-12-06T00:00:00.000Z"),
    amount: 1234,
    description: "Lunch",
    notes: "with the team",
    categoryId: OTHER_CATEGORY_ID,
  };

  it("reads the expense as it was, scoped to the user", async () => {
    expenseFindOneReturns(before);
    categoryReturns({ isArchived: false });
    findOneAndUpdateReturns(after);

    await updateExpense(data);
    expect(expenses.findOne).toHaveBeenCalledWith({ _id: EXPENSE_ID, userId: USER_ID }, DTO_FIELDS);
    expect(categories.findOne).toHaveBeenCalledWith(
      { _id: OTHER_CATEGORY_ID, userId: USER_ID },
      { isArchived: 1 },
    );
  });

  it("sets the new fields, including notes, with validators on", async () => {
    expenseFindOneReturns(before);
    categoryReturns({ isArchived: false });
    const select = findOneAndUpdateReturns(after);

    await updateExpense(data);
    expect(expenses.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: EXPENSE_ID, userId: USER_ID },
      {
        $set: {
          categoryId: OTHER_CATEGORY_ID,
          amount: 1234,
          date: new Date("2026-12-06T00:00:00.000Z"),
          description: "Lunch",
          notes: "with the team",
        },
      },
      { returnDocument: "after", runValidators: true },
    );
    expect(select).toHaveBeenCalledWith(DTO_FIELDS);
  });

  it("removes notes when they are cleared", async () => {
    expenseFindOneReturns(before);
    categoryReturns({ isArchived: false });
    findOneAndUpdateReturns({ ...after, notes: undefined });

    const dto = await updateExpense({ ...data, notes: undefined });
    const update = expenses.findOneAndUpdate.mock.calls[0][1] as {
      $set: Record<string, unknown>;
      $unset?: Record<string, unknown>;
    };
    expect(update.$set).not.toHaveProperty("notes");
    expect(update.$unset).toEqual({ notes: "" });
    expect(dto.notes).toBeNull();
  });

  it("passes the before and after snapshots to the summary, after the write", async () => {
    expenseFindOneReturns(before);
    categoryReturns({ isArchived: false });
    findOneAndUpdateReturns(after);

    await updateExpense(data);
    expect(recordExpenseUpdated).toHaveBeenCalledWith(
      { userId: USER_ID, categoryId: CATEGORY_ID, amount: 500, date: before.date },
      { userId: USER_ID, categoryId: OTHER_CATEGORY_ID, amount: 1234, date: after.date },
    );
    expect(order(recordExpenseUpdated)).toBeGreaterThan(order(expenses.findOneAndUpdate));
  });

  it("returns the DTO of the updated expense", async () => {
    expenseFindOneReturns(before);
    categoryReturns({ isArchived: false });
    findOneAndUpdateReturns(after);
    await expect(updateExpense(data)).resolves.toEqual({
      id: EXPENSE_ID,
      date: "2026-12-06",
      amount: 1234,
      description: "Lunch",
      notes: "with the team",
      categoryId: OTHER_CATEGORY_ID,
    });
  });

  it("lets an expense keep the archived category it already has", async () => {
    expenseFindOneReturns(before);
    categoryReturns({ isArchived: true });
    findOneAndUpdateReturns({ ...after, categoryId: CATEGORY_ID });
    await expect(updateExpense({ ...data, categoryId: CATEGORY_ID })).resolves.toMatchObject({
      categoryId: CATEGORY_ID,
    });
  });

  it("rejects switching to a different archived category", async () => {
    expenseFindOneReturns(before);
    categoryReturns({ isArchived: true });
    await expectAppError(updateExpense(data), "CATEGORY_UNAVAILABLE", "categoryId");
    expect(expenses.findOneAndUpdate).not.toHaveBeenCalled();
    expect(recordExpenseUpdated).not.toHaveBeenCalled();
  });

  it("rejects a category that is missing or another user's", async () => {
    expenseFindOneReturns(before);
    categoryReturns(null);
    await expectAppError(updateExpense(data), "CATEGORY_UNAVAILABLE", "categoryId");
    expect(expenses.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("rejects a future date", async () => {
    expenseFindOneReturns(before);
    categoryReturns({ isArchived: false });
    await expectAppError(updateExpense({ ...data, date: "2026-12-07" }), "DATE_IN_FUTURE", "date");
    expect(expenses.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("reports a missing or foreign expense as not found, before any other check", async () => {
    expenseFindOneReturns(null);
    const error = await expectAppError(updateExpense(data), "EXPENSE_NOT_FOUND");
    expect(error.title).not.toContain(EXPENSE_ID);
    expect(error.description).not.toContain(EXPENSE_ID);
    expect(categories.findOne).not.toHaveBeenCalled();
    expect(expenses.findOneAndUpdate).not.toHaveBeenCalled();
    expect(recordExpenseUpdated).not.toHaveBeenCalled();
  });

  it("reports not found when the expense is deleted between the read and the write", async () => {
    expenseFindOneReturns(before);
    categoryReturns({ isArchived: false });
    findOneAndUpdateReturns(null);
    await expectAppError(updateExpense(data), "EXPENSE_NOT_FOUND");
    expect(recordExpenseUpdated).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// deleteExpense

describe("deleteExpense", () => {
  const doc = {
    _id: EXPENSE_ID,
    date: new Date("2026-11-01T00:00:00.000Z"),
    amount: 500,
    description: "Old",
    categoryId: CATEGORY_ID,
  };

  it("deletes the user's expense and then updates the summary", async () => {
    const select = findOneAndDeleteReturns(doc);
    await expect(deleteExpense({ id: EXPENSE_ID })).resolves.toBeUndefined();
    expect(expenses.findOneAndDelete).toHaveBeenCalledWith({ _id: EXPENSE_ID, userId: USER_ID });
    expect(select).toHaveBeenCalledWith(DTO_FIELDS);
    expect(recordExpenseDeleted).toHaveBeenCalledWith({
      userId: USER_ID,
      categoryId: CATEGORY_ID,
      amount: 500,
      date: doc.date,
    });
    expect(order(recordExpenseDeleted)).toBeGreaterThan(order(expenses.findOneAndDelete));
  });

  it("reports a missing or foreign expense as not found", async () => {
    findOneAndDeleteReturns(null);
    await expectAppError(deleteExpense({ id: EXPENSE_ID }), "EXPENSE_NOT_FOUND");
    expect(recordExpenseDeleted).not.toHaveBeenCalled();
  });
});
