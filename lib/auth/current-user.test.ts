import { Types } from "mongoose";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { auth } from "@/auth";
import { getUserId, requireUserId } from "./current-user";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT ${path}`);
  },
}));

const ID = "665f00000000000000000001";
const mockSession = (session: object | null) =>
  vi.mocked(auth).mockResolvedValue(session as never);

beforeEach(() => {
  vi.resetAllMocks();
});

describe("getUserId", () => {
  it("returns the session's user as an ObjectId", async () => {
    mockSession({ user: { id: ID } });
    const id = await getUserId();
    expect(id).toBeInstanceOf(Types.ObjectId);
    expect(String(id)).toBe(ID);
  });

  it.each([null, {}, { user: {} }])("returns null for session %j", async (session) => {
    mockSession(session);
    expect(await getUserId()).toBeNull();
  });
});

describe("requireUserId", () => {
  it("returns the signed-in user's ID", async () => {
    mockSession({ user: { id: ID } });
    expect(String(await requireUserId())).toBe(ID);
  });

  it("redirects to login when signed out", async () => {
    mockSession(null);
    await expect(requireUserId()).rejects.toThrow("REDIRECT /login");
  });
});
