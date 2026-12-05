import "server-only";

import type { Types } from "mongoose";

import {
  CategoryModel,
  DEFAULT_CATEGORY_NAMES,
  ExpenseModel,
  MonthlySummaryModel,
  SessionModel,
  UserModel,
} from "@/lib/db/models";

type UserId = Types.ObjectId | string;

/** Gives a new user their own copy of the default categories. Call at signup. */
export async function seedDefaultCategories(userId: UserId): Promise<void> {
  await CategoryModel.insertMany(
    DEFAULT_CATEGORY_NAMES.map((name) => ({ userId, name })),
  );
}

/**
 * Deletes a user and everything they own. Sessions go first so the account
 * is signed out everywhere immediately; the user document goes last so a
 * partial failure can be retried with the same id.
 */
export async function deleteUserAndData(userId: UserId): Promise<void> {
  await SessionModel.deleteMany({ userId });
  await ExpenseModel.deleteMany({ userId });
  await MonthlySummaryModel.deleteMany({ userId });
  await CategoryModel.deleteMany({ userId });
  await UserModel.deleteOne({ _id: userId });
}
