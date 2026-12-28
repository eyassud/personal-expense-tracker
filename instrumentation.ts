import type { Instrumentation } from "next";

/**
 * Logs server errors that nothing handled. Leave out the headers (session
 * cookie) and the path (its query can hold personal data).
 */
export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context,
) => {
  console.error({
    error,
    digest:
      error instanceof Error && "digest" in error ? error.digest : undefined,
    method: request.method,
    route: context.routePath,
    type: context.routeType,
  });
};
