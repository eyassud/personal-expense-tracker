import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireUserId } from "@/lib/auth/current-user";
import { User } from "@/lib/db/models/user";
import { getProfile } from "./profile";

vi.mock("@/lib/auth/current-user", () => ({ requireUserId: vi.fn() }));
vi.mock("@/lib/db/connect", () => ({ connectToDatabase: vi.fn() }));
vi.mock("@/lib/db/models/user", () => ({ User: { findOne: vi.fn() } }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT ${path}`);
  },
}));

const userId = new Types.ObjectId();
const lean = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireUserId).mockResolvedValue(userId);
  vi.mocked(User.findOne).mockReturnValue({ select: () => ({ lean }) } as never);
});

describe("getProfile", () => {
  it("returns only the name and email of the session's user", async () => {
    lean.mockResolvedValue({
      _id: userId,
      name: "Ada",
      email: "ada@example.com",
      passwordHash: "stored-hash",
    });
    expect(await getProfile()).toEqual({ name: "Ada", email: "ada@example.com" });
    expect(User.findOne).toHaveBeenCalledExactlyOnceWith({ _id: userId });
  });

  it("redirects to login when the account no longer exists", async () => {
    lean.mockResolvedValue(null);
    await expect(getProfile()).rejects.toThrow("REDIRECT /login");
  });

  it("makes no query when signed out", async () => {
    const redirected = new Error("REDIRECT /login");
    vi.mocked(requireUserId).mockRejectedValue(redirected);
    await expect(getProfile()).rejects.toBe(redirected);
    expect(User.findOne).not.toHaveBeenCalled();
  });
});
