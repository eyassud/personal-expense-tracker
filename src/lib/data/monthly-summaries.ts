import "server-only";

import { Types } from "mongoose";

import { ExpenseModel, MonthlySummaryModel } from "@/lib/db/models";

/**
 * The only code that writes `monthlySummaries`. The expense create/edit/delete
 * functions call `recordExpense*` after their own write succeeds.
 *
 * MongoDB here is standalone (no transactions), so the expense write and the
 * summary $inc are separate. If the $inc fails, the affected months are
 * rebuilt from `expenses`. If that also fails, the error is logged and the
 * expense write still stands; `npm run db:rebuild-summaries` repairs it.
 */

type UserId = Types.ObjectId | string;

/** The fields of an expense that affect its summary. */
export type ExpenseSnapshot = {
  userId: UserId;
  categoryId: UserId;
  amount: number;
  date: Date;
};

export function toMonthKey(date: Date): string {
  return date.toISOString().slice(0, 7);
}

function monthRange(month: string): { start: Date; end: Date } {
  const [year, m] = month.split("-").map(Number);
  return {
    start: new Date(Date.UTC(year, m - 1, 1)),
    end: new Date(Date.UTC(year, m, 1)),
  };
}

async function applyDelta(
  userId: UserId,
  month: string,
  categoryId: UserId,
  amount: number,
  count: number,
): Promise<void> {
  const cat = `byCategory.${String(categoryId)}`;
  await MonthlySummaryModel.updateOne(
    { userId, month },
    {
      $inc: {
        totalAmount: amount,
        expenseCount: count,
        [`${cat}.total`]: amount,
        [`${cat}.count`]: count,
      },
    },
    { upsert: true },
  );

  if (count < 0) {
    // Drop entries that reached zero so summaries match a fresh rebuild.
    await MonthlySummaryModel.updateOne(
      { userId, month, [`${cat}.count`]: { $lte: 0 } },
      { $unset: { [cat]: "" } },
    );
    await MonthlySummaryModel.deleteOne({ userId, month, expenseCount: { $lte: 0 } });
  }
}

/** Recomputes one month from `expenses` and overwrites its summary. */
export async function rebuildMonthlySummary(userId: UserId, month: string): Promise<void> {
  const uid = new Types.ObjectId(String(userId));
  const { start, end } = monthRange(month);

  const rows = await ExpenseModel.aggregate<{
    _id: Types.ObjectId;
    total: number;
    count: number;
  }>([
    { $match: { userId: uid, date: { $gte: start, $lt: end } } },
    { $group: { _id: "$categoryId", total: { $sum: "$amount" }, count: { $sum: 1 } } },
  ]);

  if (rows.length === 0) {
    await MonthlySummaryModel.deleteOne({ userId: uid, month });
    return;
  }

  const byCategory: Record<string, { total: number; count: number }> = {};
  let totalAmount = 0;
  let expenseCount = 0;
  for (const row of rows) {
    byCategory[row._id.toHexString()] = { total: row.total, count: row.count };
    totalAmount += row.total;
    expenseCount += row.count;
  }

  await MonthlySummaryModel.updateOne(
    { userId: uid, month },
    { $set: { totalAmount, expenseCount, byCategory, recomputedAt: new Date() } },
    { upsert: true },
  );
}

async function applyOrRebuild(
  userId: UserId,
  months: string[],
  apply: () => Promise<void>,
): Promise<void> {
  try {
    await apply();
  } catch (applyError) {
    try {
      for (const month of new Set(months)) await rebuildMonthlySummary(userId, month);
    } catch (rebuildError) {
      console.error("Monthly summary update and rebuild both failed", {
        userId: String(userId),
        months,
        applyError,
        rebuildError,
      });
    }
  }
}

export function recordExpenseCreated(e: ExpenseSnapshot): Promise<void> {
  const month = toMonthKey(e.date);
  return applyOrRebuild(e.userId, [month], () =>
    applyDelta(e.userId, month, e.categoryId, e.amount, 1),
  );
}

export function recordExpenseDeleted(e: ExpenseSnapshot): Promise<void> {
  const month = toMonthKey(e.date);
  return applyOrRebuild(e.userId, [month], () =>
    applyDelta(e.userId, month, e.categoryId, -e.amount, -1),
  );
}

/** `before` must be read from the database before the expense was updated. */
export function recordExpenseUpdated(
  before: ExpenseSnapshot,
  after: ExpenseSnapshot,
): Promise<void> {
  if (String(before.userId) !== String(after.userId)) {
    throw new Error("An expense cannot move between users");
  }
  const oldMonth = toMonthKey(before.date);
  const newMonth = toMonthKey(after.date);
  const sameBucket =
    oldMonth === newMonth && String(before.categoryId) === String(after.categoryId);

  return applyOrRebuild(after.userId, [oldMonth, newMonth], async () => {
    if (sameBucket) {
      const diff = after.amount - before.amount;
      if (diff !== 0) await applyDelta(after.userId, newMonth, after.categoryId, diff, 0);
      return;
    }
    await applyDelta(before.userId, oldMonth, before.categoryId, -before.amount, -1);
    await applyDelta(after.userId, newMonth, after.categoryId, after.amount, 1);
  });
}

/** All months that have expenses or a summary for this user, oldest first. */
export async function listSummaryMonths(userId: UserId): Promise<string[]> {
  const uid = new Types.ObjectId(String(userId));
  const [fromExpenses, fromSummaries] = await Promise.all([
    ExpenseModel.aggregate<{ _id: string }>([
      { $match: { userId: uid } },
      { $group: { _id: { $dateToString: { date: "$date", format: "%Y-%m" } } } },
    ]),
    MonthlySummaryModel.distinct("month", { userId: uid }),
  ]);
  return [...new Set([...fromExpenses.map((r) => r._id), ...fromSummaries])].sort();
}
