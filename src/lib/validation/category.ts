import { z } from "zod";

import { messages } from "./messages";
import { objectId } from "./primitives";

/**
 * Category schemas shared by the category dialogs and the Server Actions
 * (docs/errors-and-validation.md §2). Isomorphic, strict, never contain a userId.
 * The 50-character limit matches the Category Mongoose schema.
 */

export const CATEGORY_NAME_MAX = 50;

export const categoryName = z
  .string({ error: messages.categoryName.required })
  .trim()
  .min(1, { error: messages.categoryName.required })
  .max(CATEGORY_NAME_MAX, { error: messages.categoryName.tooLong });

export const createCategorySchema = z.strictObject({ name: categoryName });

export const renameCategorySchema = z.strictObject({ id: objectId, name: categoryName });

/** Archive, restore and delete only need the id. */
export const categoryIdSchema = z.strictObject({ id: objectId });

/** What the client sends. */
export type CreateCategoryInput = z.input<typeof createCategorySchema>;
export type RenameCategoryInput = z.input<typeof renameCategorySchema>;
export type CategoryIdInput = z.input<typeof categoryIdSchema>;

/** What the data layer receives (name trimmed). */
export type CreateCategoryData = z.output<typeof createCategorySchema>;
export type RenameCategoryData = z.output<typeof renameCategorySchema>;
export type CategoryIdData = z.output<typeof categoryIdSchema>;

/**
 * Search params of /app/expenses/categories (docs/routing.md §4.3). Invalid
 * values fall back to the default instead of failing.
 */
export const categoriesSearchSchema = z.object({
  tab: z.enum(["active", "archived"]).catch("active"),
});

export type CategoriesTab = z.output<typeof categoriesSearchSchema>["tab"];
