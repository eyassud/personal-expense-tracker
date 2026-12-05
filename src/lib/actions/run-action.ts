import "server-only";

import { unstable_rethrow } from "next/navigation";

import { logServerError } from "@/lib/log";
import { messages } from "@/lib/validation/messages";
import { AppError, type ActionResult } from "@/lib/validation/results";

/**
 * Runs a Server Action body so every action handles errors the same way
 * (docs/errors-and-validation.md §4.1): expected AppErrors become results,
 * redirect()/notFound() pass through, anything else is logged and replaced by a
 * generic message with a reference.
 */
export async function runAction<T>(
  name: string,
  fn: () => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof AppError) return error.toResult();
    const reference = logServerError(error, { action: name });
    return {
      ok: false,
      formError: {
        title: messages.form.unexpectedTitle,
        description: messages.form.unexpectedDescription,
        reference,
      },
    };
  }
}
