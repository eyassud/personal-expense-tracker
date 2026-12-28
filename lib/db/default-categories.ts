import "server-only";
import mongoose, { type Types } from "mongoose";
import { connectToDatabase } from "./connect";
import { Category } from "./models/category";

const DUPLICATE_KEY = 11000;

export const DEFAULT_CATEGORIES = [
  { name: "Food", color: "#16a34a" },
  { name: "Rent", color: "#2563eb" },
  { name: "Transport", color: "#ea580c" },
  { name: "Utilities", color: "#ca8a04" },
  { name: "Shopping", color: "#db2777" },
  { name: "Health", color: "#dc2626" },
  { name: "Entertainment", color: "#7c3aed" },
  { name: "Other", color: "#52525b" },
];

/**
 * Gives a new user their own copy of the default categories. Safe to retry if
 * signup fails partway. Only call it during signup: later on it would bring
 * back defaults the user has renamed or deleted.
 */
export async function createDefaultCategories(userId: Types.ObjectId) {
  await connectToDatabase();
  // Skipping duplicates relies on the unique index, so wait until it exists.
  await Category.init();

  try {
    await Category.insertMany(
      DEFAULT_CATEGORIES.map((category) => ({ ...category, userId })),
      // Unordered: carry on past categories that already exist.
      { ordered: false, throwOnValidationError: true },
    );
  } catch (error) {
    const writeErrors =
      error instanceof mongoose.mongo.MongoBulkWriteError
        ? [error.writeErrors].flat()
        : [];
    // An empty list is another failure, such as a lost connection.
    const onlyDuplicates =
      writeErrors.length > 0 &&
      writeErrors.every(({ code }) => code === DUPLICATE_KEY);
    if (!onlyDuplicates) throw error;
  }
}
