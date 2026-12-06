import "server-only";

import { cache } from "react";

import { requireUser } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connect";
import { CategoryModel } from "@/lib/db/models";

/** What the UI may know about a category. */
export type CategoryDTO = { id: string; name: string; isArchived: boolean };

/**
 * All of the current user's categories, active first, then by name. Archived
 * ones are included so existing expenses can still show their category.
 */
export const listCategories = cache(async (): Promise<CategoryDTO[]> => {
  const { userId } = await requireUser();
  await connectDB();
  const docs = await CategoryModel.find({ userId }, { name: 1, isArchived: 1 })
    .sort({ isArchived: 1, name: 1 })
    .lean();
  return docs.map((doc) => ({
    id: String(doc._id),
    name: doc.name,
    isArchived: doc.isArchived,
  }));
});
