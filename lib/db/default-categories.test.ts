import mongoose, { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultCategories, DEFAULT_CATEGORIES } from "./default-categories";
import { Category } from "./models/category";

vi.mock("./connect", () => ({ connectToDatabase: vi.fn() }));
vi.mock("./models/category", () => ({
  Category: { init: vi.fn(), insertMany: vi.fn() },
}));

const userId = new Types.ObjectId();

const bulkError = (...codes: number[]) =>
  new mongoose.mongo.MongoBulkWriteError(
    { message: "bulk write failed", code: codes[0], writeErrors: codes.map((code) => ({ code })) } as never,
    {} as never,
  );

beforeEach(() => {
  vi.resetAllMocks();
});

describe("createDefaultCategories", () => {
  it("gives the user their own copy of every default", async () => {
    await createDefaultCategories(userId);
    expect(vi.mocked(Category.insertMany).mock.calls[0][0]).toEqual(
      DEFAULT_CATEGORIES.map(({ name, color }) => ({ name, color, userId })),
    );
  });

  it("carries on past categories that already exist", async () => {
    vi.mocked(Category.insertMany).mockRejectedValue(bulkError(11000, 11000));
    await expect(createDefaultCategories(userId)).resolves.toBeUndefined();
    expect(Category.insertMany).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ ordered: false }),
    );
  });

  it.each([
    ["some errors are not duplicates", bulkError(11000, 121)],
    [
      // The driver wraps a lost connection like this, with no write errors.
      "the connection is lost",
      new mongoose.mongo.MongoBulkWriteError(
        new mongoose.mongo.MongoNetworkError("connection closed") as never,
        {} as never,
      ),
    ],
    ["the error is unrelated", new Error("unexpected")],
  ])("throws when %s", async (_, error) => {
    vi.mocked(Category.insertMany).mockRejectedValue(error);
    await expect(createDefaultCategories(userId)).rejects.toBe(error);
  });
});
