import { describe, expect, it } from "vitest";
import { authConfig } from "./auth.config";

const authorize = (path: string, auth: object | null = null) =>
  authConfig.callbacks.authorized({
    auth,
    request: { nextUrl: new URL(path, "http://localhost:3000") },
  } as never);

describe("authorized", () => {
  it.each(["/login", "/signup", "/api/health", "/login?callbackUrl=%2Fexpenses"])(
    "lets signed-out visitors open %s",
    (path) => {
      expect(authorize(path)).toBe(true);
    },
  );

  it.each(["/", "/dashboard", "/unknown", "/login-history", "/login/help"])(
    "sends signed-out visitors from %s to login",
    (path) => {
      expect(authorize(path)).toBe(false);
    },
  );

  it.each(["/api/expenses", "/api/health/details"])(
    "answers signed-out requests to %s with 401",
    async (path) => {
      const response = authorize(path) as Response;
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "Unauthorized" });
    },
  );

  // Redirecting from /login would loop when the session has been revoked.
  it.each(["/dashboard", "/api/expenses", "/login"])(
    "lets signed-in users open %s",
    (path) => {
      expect(authorize(path, { user: { id: "user-1" } })).toBe(true);
    },
  );
});
