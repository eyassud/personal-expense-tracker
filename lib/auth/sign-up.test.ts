import mongoose, { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultCategories } from "@/lib/db/default-categories";
import { Category } from "@/lib/db/models/category";
import { User } from "@/lib/db/models/user";
import { hashPassword } from "./password";
import { createAccount } from "./sign-up";

vi.mock("@/lib/db/connect", () => ({ connectToDatabase: vi.fn() }));
vi.mock("@/lib/db/default-categories", () => ({
  createDefaultCategories: vi.fn(),
}));
vi.mock("@/lib/db/models/category", () => ({
  Category: { deleteMany: vi.fn() },
}));
vi.mock("@/lib/db/models/user", () => ({
  User: { init: vi.fn(), create: vi.fn(), deleteOne: vi.fn() },
}));
vi.mock("./password", () => ({ hashPassword: vi.fn() }));

const INPUT = {
  name: "Ada",
  email: "ada@example.com",
  password: "not-a-real-password",
};
const userId = new Types.ObjectId();

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(hashPassword).mockResolvedValue("hashed");
  vi.mocked(User.create).mockResolvedValue({ _id: userId } as never);
});

describe("createAccount", () => {
  it("stores the hash, never the password, and adds the categories", async () => {
    expect(await createAccount(INPUT)).toBe(true);
    expect(hashPassword).toHaveBeenCalledWith(INPUT.password);
    expect(User.create).toHaveBeenCalledExactlyOnceWith({
      name: "Ada",
      email: "ada@example.com",
      passwordHash: "hashed",
    });
    expect(createDefaultCategories).toHaveBeenCalledExactlyOnceWith(userId);
  });

  it("waits for the unique email index before creating the user", async () => {
    let isIndexReady = false;
    vi.mocked(User.init).mockImplementation((async () => {
      await new Promise((resolve) => setImmediate(resolve));
      isIndexReady = true;
    }) as never);
    vi.mocked(User.create).mockImplementation((async () => {
      expect(isIndexReady).toBe(true);
      return { _id: userId };
    }) as never);
    expect(await createAccount(INPUT)).toBe(true);
  });

  it("returns false when the email is already registered", async () => {
    vi.mocked(User.create).mockRejectedValue(
      new mongoose.mongo.MongoServerError({ message: "duplicate", code: 11000 }),
    );
    expect(await createAccount(INPUT)).toBe(false);
    expect(createDefaultCategories).not.toHaveBeenCalled();
    expect(User.deleteOne).not.toHaveBeenCalled();
  });

  it("throws other errors from creating the user", async () => {
    const failure = new Error("database down");
    vi.mocked(User.create).mockRejectedValue(failure);
    await expect(createAccount(INPUT)).rejects.toBe(failure);
  });

  it("removes only the new user's records when the categories fail", async () => {
    const failure = new Error("database down");
    vi.mocked(createDefaultCategories).mockRejectedValue(failure);
    await expect(createAccount(INPUT)).rejects.toBe(failure);
    expect(Category.deleteMany).toHaveBeenCalledExactlyOnceWith({ userId });
    expect(User.deleteOne).toHaveBeenCalledExactlyOnceWith({ _id: userId });
  });

  it("still removes the user when removing the categories fails", async () => {
    const failure = new Error("database down");
    vi.mocked(createDefaultCategories).mockRejectedValue(failure);
    vi.mocked(Category.deleteMany).mockRejectedValue(new Error("cleanup failed"));
    await expect(createAccount(INPUT)).rejects.toBe(failure);
    expect(User.deleteOne).toHaveBeenCalledExactlyOnceWith({ _id: userId });
  });
});
