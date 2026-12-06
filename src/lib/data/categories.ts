import "server-only";

import { Types } from "mongoose";
import { cache } from "react";

import { requireUser } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connect";
import { CategoryModel, ExpenseModel } from "@/lib/db/models";
import type {
  CategoryIdData,
  CreateCategoryData,
  RenameCategoryData,
} from "@/lib/validation/category";
import { categoryInUse, categoryNameTaken, messages } from "@/lib/validation/messages";
import { AppError } from "@/lib/validation/results";

/**
 * Category reads and writes for the signed-in user (docs/data-fetching.md §3,
 * docs/data-mutations.md §5). Every exported function calls requireUser() and
 * scopes its queries to that user; the ownedByUser guard backs this up.
 */

/** What the UI may know about a category. */
export type CategoryDTO = { id: string; name: string; isArchived: boolean };

/** A category plus how many expenses use it. */
export type CategoryWithUsageDTO = CategoryDTO & {
  /** Expenses in the given month. */
  monthCount: number;
  /** Expenses of all time: a category with any can't be deleted. */
  totalCount: number;
};

type CategoryFields = { _id: unknown; name: string; isArchived: boolean };

function toCategoryDTO(doc: CategoryFields): CategoryDTO {
  return { id: String(doc._id), name: doc.name, isArchived: doc.isArchived };
}

const DTO_FIELDS = { name: 1, isArchived: 1 } as const;

/**
 * All of the current user's categories, active first, then by name. Archived
 * ones are included so existing expenses can still show their category.
 */
export const listCategories = cache(async (): Promise<CategoryDTO[]> => {
  const { userId } = await requireUser();
  await connectDB();
  const docs = await CategoryModel.find({ userId }, DTO_FIELDS)
    .sort({ isArchived: 1, name: 1 })
    .lean();
  return docs.map(toCategoryDTO);
});

/**
 * The current user's categories with expense counts for `month` ("YYYY-MM",
 * the current month in the user's time zone) and of all time. One query for the
 * categories and one aggregate for the counts, run in parallel.
 */
export async function listCategoriesWithUsage(month: string): Promise<CategoryWithUsageDTO[]> {
  const { userId } = await requireUser();
  const [year, m] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year, m - 1, 1));
  const end = new Date(Date.UTC(year, m, 1));
  await connectDB();

  const [categories, usage] = await Promise.all([
    listCategories(),
    ExpenseModel.aggregate<{ _id: Types.ObjectId; total: number; month: number }>([
      { $match: { userId: new Types.ObjectId(userId) } },
      {
        $group: {
          _id: "$categoryId",
          total: { $sum: 1 },
          month: {
            $sum: {
              $cond: [{ $and: [{ $gte: ["$date", start] }, { $lt: ["$date", end] }] }, 1, 0],
            },
          },
        },
      },
    ]),
  ]);

  const usageById = new Map(usage.map((row) => [String(row._id), row]));
  return categories.map((category) => {
    const row = usageById.get(category.id);
    return { ...category, monthCount: row?.month ?? 0, totalCount: row?.total ?? 0 };
  });
}

// ---------------------------------------------------------------------------
// Writes

const categoryNotFound = () =>
  new AppError("CATEGORY_NOT_FOUND", {
    title: "This category no longer exists",
    description: "It may have been deleted. Refresh the page and try again.",
  });

const nameTaken = (name: string) =>
  new AppError("CATEGORY_NAME_TAKEN", {
    title: messages.form.checkFields,
    description: categoryNameTaken(name),
    field: "name",
  });

function isDuplicateKeyError(error: unknown): boolean {
  return (error as { code?: number } | null)?.code === 11000;
}

export async function createCategory(data: CreateCategoryData): Promise<CategoryDTO> {
  const { userId } = await requireUser();
  await connectDB();
  try {
    const doc = await CategoryModel.create({ userId, name: data.name });
    return toCategoryDTO(doc);
  } catch (error) {
    // The unique { userId, nameKey } index: same name, any case.
    if (isDuplicateKeyError(error)) throw nameTaken(data.name);
    throw error;
  }
}

export async function renameCategory(data: RenameCategoryData): Promise<CategoryDTO> {
  const { userId } = await requireUser();
  await connectDB();
  try {
    // The schema's update hook keeps nameKey in sync with name.
    const doc = await CategoryModel.findOneAndUpdate(
      { _id: data.id, userId },
      { $set: { name: data.name } },
      { returnDocument: "after", runValidators: true },
    )
      .select(DTO_FIELDS)
      .lean();
    if (!doc) throw categoryNotFound();
    return toCategoryDTO(doc);
  } catch (error) {
    if (isDuplicateKeyError(error)) throw nameTaken(data.name);
    throw error;
  }
}

async function setArchived(id: string, isArchived: boolean): Promise<CategoryDTO> {
  const { userId } = await requireUser();
  await connectDB();
  const doc = await CategoryModel.findOneAndUpdate(
    { _id: id, userId },
    { $set: { isArchived } },
    { returnDocument: "after" },
  )
    .select(DTO_FIELDS)
    .lean();
  if (!doc) throw categoryNotFound();
  return toCategoryDTO(doc);
}

/** Archived categories keep their expenses but can't be picked for new ones. */
export async function archiveCategory(data: CategoryIdData): Promise<CategoryDTO> {
  return setArchived(data.id, true);
}

/**
 * Names are unique per user across active and archived categories, so a
 * restore can't create a duplicate.
 */
export async function restoreCategory(data: CategoryIdData): Promise<CategoryDTO> {
  return setArchived(data.id, false);
}

/** Hard-deletes a category that no expense uses (CLAUDE.md category rule). */
export async function deleteCategory(data: CategoryIdData): Promise<void> {
  const { userId } = await requireUser();
  await connectDB();

  const owned = await CategoryModel.exists({ _id: data.id, userId });
  if (!owned) throw categoryNotFound();

  const used = await ExpenseModel.countDocuments({ userId, categoryId: data.id });
  if (used > 0) {
    throw new AppError("CATEGORY_IN_USE", {
      title: "This category is in use",
      description: categoryInUse(used),
    });
  }

  const { deletedCount } = await CategoryModel.deleteOne({ _id: data.id, userId });
  if (deletedCount === 0) throw categoryNotFound();
}
