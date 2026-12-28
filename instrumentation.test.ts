import { afterEach, expect, it, vi } from "vitest";
import { onRequestError } from "./instrumentation";

afterEach(() => {
  vi.restoreAllMocks();
});

it("logs where an error happened, without the cookie or the query", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const error = Object.assign(new Error("failed"), { digest: "123" });

  onRequestError(
    error,
    {
      method: "GET",
      path: "/expenses/1?q=private-search",
      headers: { cookie: "session=private-cookie" },
    },
    {
      routePath: "/expenses/[id]",
      routeType: "render",
      routerKind: "App Router",
      renderSource: "react-server-components",
      revalidateReason: undefined,
    },
  );

  expect(log).toHaveBeenCalledExactlyOnceWith({
    error,
    digest: "123",
    method: "GET",
    route: "/expenses/[id]",
    type: "render",
  });
});
