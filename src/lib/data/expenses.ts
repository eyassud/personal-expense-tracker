import "server-only";

import type { Types } from "mongoose";
import { z } from "zod";

import { requireUser } from "@/lib/auth/session";
import { getUserPreferences } from "@/lib/data/auth";
import {
  recordExpenseCreated,
  recordExpenseDeleted,
  recordExpenseUpdated,
  type ExpenseSnapshot,
} from "@/lib/data/monthly-summaries";
import { connectDB } from "@/lib/db/connect";
import { CategoryModel, ExpenseModel } from "@/lib/db/models";
import { shiftMonth, todayInTimeZone } from "@/lib/format";
import { monthKey } from "@/lib/validation/dashboard";
import type {
  CreateExpenseData,
  DeleteExpenseData,
  UpdateExpenseData,
} from "@/lib/validation/expense";
import { messages } from "@/lib/validation/messages";
import { objectId } from "@/lib/validation/primitives";
import { AppError } from "@/lib/validation/results";

/**
 * Expense reads and writes for the signed-in user (docs/data-fetching.md §3,
 * docs/data-mutations.md §5). Every exported function calls requireUser() and
 * scopes its queries to that user; the ownedByUser guard backs this up.
 */

/** What the UI may know about an expense. */
export type ExpenseDTO = {
  id: string;
  /** Calendar day, "YYYY-MM-DD". */
  date: string;
  /** Whole cents in the user's currency. */
  amount: number;
  description: string;
  notes: string | null;
  categoryId: string;
};

export type ExpensePage = {
  items: ExpenseDTO[];
  /** Cursor for the newer page, or null on the newest page. */
  prevCursor: string | null;
  /** Cursor for the older page, or null on the oldest page. */
  nextCursor: string | null;
};

export const EXPENSES_PAGE_SIZE = 25;

const DTO_FIELDS = { _id: 1, date: 1, amount: 1, description: 1, notes: 1, categoryId: 1 } as const;

type ExpenseFields = {
  _id: Types.ObjectId | string;
  userId?: Types.ObjectId | string;
  date: Date;
  amount: number;
  description: string;
  notes?: string | null;
  categoryId: Types.ObjectId | string;
};

function toExpenseDTO(doc: ExpenseFields): ExpenseDTO {
  return {
    id: String(doc._id),
    date: doc.date.toISOString().slice(0, 10),
    amount: doc.amount,
    description: doc.description,
    notes: doc.notes ?? null,
    categoryId: String(doc.categoryId),
  };
}

function toSnapshot(userId: string, doc: ExpenseFields): ExpenseSnapshot {
  return { userId, categoryId: doc.categoryId, amount: doc.amount, date: doc.date };
}

/** "YYYY-MM-DD" → UTC midnight of that day (CLAUDE.md date rule). */
function toUtcMidnight(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

// ---------------------------------------------------------------------------
// Cursor pagination on { date: -1, _id: -1 } (index { userId, date, _id }).
// The cursor is opaque to the client: base64url JSON of the boundary row and a
// direction. Anything that doesn't decode is treated as "first page".

const cursorSchema = z.strictObject({
  dir: z.enum(["next", "prev"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  id: objectId,
});

type Cursor = z.infer<typeof cursorSchema>;

function encodeCursor(dir: Cursor["dir"], expense: ExpenseDTO): string {
  return Buffer.from(JSON.stringify({ dir, date: expense.date, id: expense.id })).toString(
    "base64url",
  );
}

function decodeCursor(value: string | undefined): Cursor | null {
  if (!value) return null;
  try {
    const parsed = cursorSchema.safeParse(
      JSON.parse(Buffer.from(value, "base64url").toString("utf8")),
    );
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** One page of the current user's expenses, newest first. */
export async function listExpenses({ cursor }: { cursor?: string }): Promise<ExpensePage> {
  const { userId } = await requireUser();
  const boundary = decodeCursor(cursor);
  await connectDB();

  if (!boundary) {
    const docs = await ExpenseModel.find({ userId }, DTO_FIELDS)
      .sort({ date: -1, _id: -1 })
      .limit(EXPENSES_PAGE_SIZE + 1)
      .lean();
    const items = docs.slice(0, EXPENSES_PAGE_SIZE).map(toExpenseDTO);
    const hasOlder = docs.length > EXPENSES_PAGE_SIZE;
    return {
      items,
      prevCursor: null,
      nextCursor: hasOlder ? encodeCursor("next", items[items.length - 1]) : null,
    };
  }

  const date = toUtcMidnight(boundary.date);
  if (boundary.dir === "next") {
    // Older than the boundary row.
    const docs = await ExpenseModel.find(
      {
        userId,
        $or: [{ date: { $lt: date } }, { date, _id: { $lt: boundary.id } }],
      },
      DTO_FIELDS,
    )
      .sort({ date: -1, _id: -1 })
      .limit(EXPENSES_PAGE_SIZE + 1)
      .lean();
    const items = docs.slice(0, EXPENSES_PAGE_SIZE).map(toExpenseDTO);
    const hasOlder = docs.length > EXPENSES_PAGE_SIZE;
    return {
      items,
      prevCursor: items.length > 0 ? encodeCursor("prev", items[0]) : null,
      nextCursor: hasOlder ? encodeCursor("next", items[items.length - 1]) : null,
    };
  }

  // Newer than the boundary row: read ascending, then flip back to newest first.
  const docs = await ExpenseModel.find(
    {
      userId,
      $or: [{ date: { $gt: date } }, { date, _id: { $gt: boundary.id } }],
    },
    DTO_FIELDS,
  )
    .sort({ date: 1, _id: 1 })
    .limit(EXPENSES_PAGE_SIZE + 1)
    .lean();
  const hasNewer = docs.length > EXPENSES_PAGE_SIZE;
  const items = docs.slice(0, EXPENSES_PAGE_SIZE).reverse().map(toExpenseDTO);
  return {
    items,
    prevCursor: hasNewer ? encodeCursor("prev", items[0]) : null,
    nextCursor: items.length > 0 ? encodeCursor("next", items[items.length - 1]) : null,
  };
}

export const RECENT_EXPENSES_LIMIT = 5;

/**
 * The newest expenses of the current user in `month` ("YYYY-MM"), for the
 * Overview. Uses the { userId, date, _id } index.
 */
export async function listRecentExpenses(month: string): Promise<ExpenseDTO[]> {
  const { userId } = await requireUser();
  if (!monthKey.safeParse(month).success) return [];
  const start = toUtcMidnight(`${month}-01`);
  const end = toUtcMidnight(`${shiftMonth(month, 1)}-01`);
  await connectDB();
  const docs = await ExpenseModel.find({ userId, date: { $gte: start, $lt: end } }, DTO_FIELDS)
    .sort({ date: -1, _id: -1 })
    .limit(RECENT_EXPENSES_LIMIT)
    .lean();
  return docs.map(toExpenseDTO);
}

// ---------------------------------------------------------------------------
// Writes

const expenseNotFound = () =>
  new AppError("EXPENSE_NOT_FOUND", {
    title: "This expense no longer exists",
    description: "It may have been deleted. Close this and refresh the list.",
  });

/**
 * The category must belong to the user and be active. When editing, the
 * expense may keep the archived category it already has.
 */
async function assertCategoryUsable(
  userId: string,
  categoryId: string,
  currentCategoryId?: string,
): Promise<void> {
  const category = await CategoryModel.findOne(
    { _id: categoryId, userId },
    { isArchived: 1 },
  ).lean();
  if (!category || (category.isArchived && categoryId !== currentCategoryId)) {
    throw new AppError("CATEGORY_UNAVAILABLE", {
      title: messages.form.checkFields,
      description: messages.category.unavailable,
      field: "categoryId",
    });
  }
}

/** Expense dates can't be later than today in the user's time zone. */
async function assertNotInFuture(ymd: string): Promise<void> {
  const { timezone } = await getUserPreferences();
  if (ymd > todayInTimeZone(timezone)) {
    throw new AppError("DATE_IN_FUTURE", {
      title: messages.form.checkFields,
      description: messages.date.future,
      field: "date",
    });
  }
}

export async function createExpense(data: CreateExpenseData): Promise<ExpenseDTO> {
  const { userId } = await requireUser();
  await connectDB();
  await Promise.all([assertNotInFuture(data.date), assertCategoryUsable(userId, data.categoryId)]);

  const doc = await ExpenseModel.create({
    userId,
    categoryId: data.categoryId,
    amount: data.amount,
    date: toUtcMidnight(data.date),
    description: data.description,
    notes: data.notes,
  });

  await recordExpenseCreated(toSnapshot(userId, doc));
  return toExpenseDTO(doc);
}

export async function updateExpense(data: UpdateExpenseData): Promise<ExpenseDTO> {
  const { userId } = await requireUser();
  await connectDB();

  // Read first: the summary update needs the expense as it was (CLAUDE.md).
  const before = await ExpenseModel.findOne({ _id: data.id, userId }, DTO_FIELDS).lean();
  if (!before) throw expenseNotFound();

  await Promise.all([
    assertNotInFuture(data.date),
    assertCategoryUsable(userId, data.categoryId, String(before.categoryId)),
  ]);

  const set = {
    categoryId: data.categoryId,
    amount: data.amount,
    date: toUtcMidnight(data.date),
    description: data.description,
    ...(data.notes ? { notes: data.notes } : {}),
  };
  const after = await ExpenseModel.findOneAndUpdate(
    { _id: data.id, userId },
    data.notes ? { $set: set } : { $set: set, $unset: { notes: "" } },
    { returnDocument: "after", runValidators: true },
  )
    .select(DTO_FIELDS)
    .lean();
  // Deleted between the read and the write.
  if (!after) throw expenseNotFound();

  await recordExpenseUpdated(toSnapshot(userId, before), toSnapshot(userId, after));
  return toExpenseDTO(after);
}

export async function deleteExpense(data: DeleteExpenseData): Promise<void> {
  const { userId } = await requireUser();
  await connectDB();
  const doc = await ExpenseModel.findOneAndDelete({ _id: data.id, userId })
    .select(DTO_FIELDS)
    .lean();
  if (!doc) throw expenseNotFound();
  await recordExpenseDeleted(toSnapshot(userId, doc));
}
