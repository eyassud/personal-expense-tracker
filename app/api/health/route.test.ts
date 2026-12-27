import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectToDatabase } from "@/lib/db/connect";
import { GET } from "./route";

vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@/lib/db/connect", () => ({ connectToDatabase: vi.fn() }));

const ping = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(connectToDatabase).mockResolvedValue({
    connection: { db: { admin: () => ({ ping }) } },
  } as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function expectUnavailable() {
  const response = await GET();
  expect(response.status).toBe(503);
  // Exactly this, so no error details reach the public.
  expect(await response.json()).toEqual({ status: "unavailable" });
}

describe("GET /api/health", () => {
  it("returns 200 when the database answers", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(ping).toHaveBeenCalledOnce();
  });

  it("returns 503 without details when connecting fails", async () => {
    vi.mocked(connectToDatabase).mockRejectedValue(new Error("secret-host down"));
    await expectUnavailable();
  });

  it("returns 503 without details when the ping fails", async () => {
    ping.mockRejectedValue(new Error("secret-host down"));
    await expectUnavailable();
  });
});
