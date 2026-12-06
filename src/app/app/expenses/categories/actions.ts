"use server";

import { refresh } from "next/cache";

import { runAction } from "@/lib/actions/run-action";
import {
  archiveCategory,
  createCategory,
  deleteCategory,
  renameCategory,
  restoreCategory,
  type CategoryDTO,
} from "@/lib/data/categories";
import {
  categoryIdSchema,
  createCategorySchema,
  renameCategorySchema,
  type CategoryIdInput,
  type CreateCategoryInput,
  type RenameCategoryInput,
} from "@/lib/validation/category";
import { success, validationFailed, type ActionResult } from "@/lib/validation/results";

/**
 * Category mutations (docs/data-mutations.md §5). The data layer finds the user
 * and checks ownership. Category reads aren't cached yet, so refresh() re-renders
 * the current page with fresh data in the same response (data-fetching.md §6).
 */

export async function createCategoryAction(
  input: CreateCategoryInput,
): Promise<ActionResult<CategoryDTO>> {
  return runAction("createCategory", async () => {
    const parsed = createCategorySchema.safeParse(input);
    if (!parsed.success) return validationFailed(parsed.error);
    const category = await createCategory(parsed.data);
    refresh();
    return success(category);
  });
}

export async function renameCategoryAction(
  input: RenameCategoryInput,
): Promise<ActionResult<CategoryDTO>> {
  return runAction("renameCategory", async () => {
    const parsed = renameCategorySchema.safeParse(input);
    if (!parsed.success) return validationFailed(parsed.error);
    const category = await renameCategory(parsed.data);
    refresh();
    return success(category);
  });
}

export async function archiveCategoryAction(
  input: CategoryIdInput,
): Promise<ActionResult<CategoryDTO>> {
  return runAction("archiveCategory", async () => {
    const parsed = categoryIdSchema.safeParse(input);
    if (!parsed.success) return validationFailed(parsed.error);
    const category = await archiveCategory(parsed.data);
    refresh();
    return success(category);
  });
}

export async function restoreCategoryAction(
  input: CategoryIdInput,
): Promise<ActionResult<CategoryDTO>> {
  return runAction("restoreCategory", async () => {
    const parsed = categoryIdSchema.safeParse(input);
    if (!parsed.success) return validationFailed(parsed.error);
    const category = await restoreCategory(parsed.data);
    refresh();
    return success(category);
  });
}

export async function deleteCategoryAction(input: CategoryIdInput): Promise<ActionResult> {
  return runAction("deleteCategory", async () => {
    const parsed = categoryIdSchema.safeParse(input);
    if (!parsed.success) return validationFailed(parsed.error);
    await deleteCategory(parsed.data);
    refresh();
    return success();
  });
}
