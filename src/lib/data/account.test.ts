import { describe, expect, it, vi } from "vitest";

import {
  CategoryModel,
  DEFAULT_CATEGORY_NAMES,
  ExpenseModel,
  MonthlySummaryModel,
  SessionModel,
  UserModel,
} from "@/lib/db/models";

import { deleteUserAndData, seedDefaultCategories } from "./account";

vi.mock("@/lib/db/models", () => ({
  DEFAULT_CATEGORY_NAMES: ["Food", "Transport", "Other"],
  CategoryModel: { insertMany: vi.fn(), deleteMany: vi.fn() },
  ExpenseModel: { deleteMany: vi.fn() },
  MonthlySummaryModel: { deleteMany: vi.fn() },
  SessionModel: { deleteMany: vi.fn() },
  UserModel: { deleteOne: vi.fn() },
}));

const USER_ID = "64b7f0c2a1b2c3d4e5f60718";

describe("seedDefaultCategories", () => {
  it("creates one category per default name, owned by the user", async () => {
    await seedDefaultCategories(USER_ID);
    expect(CategoryModel.insertMany).toHaveBeenCalledWith(
      DEFAULT_CATEGORY_NAMES.map((name) => ({ userId: USER_ID, name })),
    );
  });
});

describe("deleteUserAndData", () => {
  it("deletes everything scoped to the user", async () => {
    await deleteUserAndData(USER_ID);
    for (const deleteMany of [
      SessionModel.deleteMany,
      ExpenseModel.deleteMany,
      MonthlySummaryModel.deleteMany,
      CategoryModel.deleteMany,
    ]) {
      expect(deleteMany).toHaveBeenCalledWith({ userId: USER_ID });
    }
    expect(UserModel.deleteOne).toHaveBeenCalledWith({ _id: USER_ID });
  });

  it("signs out first and deletes the user document last", async () => {
    await deleteUserAndData(USER_ID);
    const order = (fn: unknown) => vi.mocked(fn as () => void).mock.invocationCallOrder[0];
    const sessions = order(SessionModel.deleteMany);
    const user = order(UserModel.deleteOne);
    for (const other of [
      ExpenseModel.deleteMany,
      MonthlySummaryModel.deleteMany,
      CategoryModel.deleteMany,
    ]) {
      expect(sessions).toBeLessThan(order(other));
      expect(order(other)).toBeLessThan(user);
    }
  });

  it("stops before deleting the user if an earlier step fails, so it can be retried", async () => {
    vi.mocked(ExpenseModel.deleteMany).mockRejectedValueOnce(new Error("db down"));
    await expect(deleteUserAndData(USER_ID)).rejects.toThrow("db down");
    expect(UserModel.deleteOne).not.toHaveBeenCalled();
  });
});
