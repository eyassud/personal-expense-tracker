import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireUser } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connect";
import { CategoryModel } from "@/lib/db/models";

vi.mock("react", () => ({ cache: <T>(fn: T) => fn }));
vi.mock("@/lib/db/connect", () => ({ connectDB: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireUser: vi.fn() }));
vi.mock("@/lib/db/models", () => ({ CategoryModel: { find: vi.fn() } }));

const { listCategories } = await import("./categories");

const USER_ID = "64b7f0c2a1b2c3d4e5f60718";

/** find(...).sort(...).lean() resolving to `docs`. */
function findReturns(docs: unknown[]) {
  const lean = vi.fn().mockResolvedValue(docs);
  const sort = vi.fn().mockReturnValue({ lean });
  vi.mocked(CategoryModel.find).mockReturnValue({ sort } as never);
  return { sort, lean };
}

beforeEach(() => {
  vi.mocked(requireUser).mockResolvedValue({ userId: USER_ID });
});

describe("listCategories", () => {
  it("queries only the signed-in user's categories, active first then by name", async () => {
    const { sort } = findReturns([]);
    await listCategories();
    expect(connectDB).toHaveBeenCalled();
    expect(CategoryModel.find).toHaveBeenCalledWith({ userId: USER_ID }, { name: 1, isArchived: 1 });
    expect(sort).toHaveBeenCalledWith({ isArchived: 1, name: 1 });
  });

  it("maps documents to DTOs without internal fields", async () => {
    findReturns([
      {
        _id: { toString: () => "64b7f0c2a1b2c3d4e5f60730" },
        userId: USER_ID,
        name: "Groceries",
        nameKey: "groceries",
        isArchived: false,
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
      { _id: "64b7f0c2a1b2c3d4e5f60731", name: "Old", isArchived: true },
    ]);
    await expect(listCategories()).resolves.toEqual([
      { id: "64b7f0c2a1b2c3d4e5f60730", name: "Groceries", isArchived: false },
      { id: "64b7f0c2a1b2c3d4e5f60731", name: "Old", isArchived: true },
    ]);
  });

  it("returns an empty list when the user has no categories", async () => {
    findReturns([]);
    await expect(listCategories()).resolves.toEqual([]);
  });
});
