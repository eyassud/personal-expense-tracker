import { z } from "zod";

import { fieldsNeedAttention, messages } from "./messages";

/** The result every Server Action returns (docs/errors-and-validation.md §3). */
export type FormError = { title: string; description?: string; reference?: string };

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; formError?: FormError; fieldErrors?: Record<string, string[]> };

/** Initial state for useActionState: nothing submitted yet. */
export const idleResult = { ok: false } as const satisfies ActionResult<never>;

export function success(): ActionResult<undefined>;
export function success<T>(data: T): ActionResult<T>;
export function success<T>(data?: T): ActionResult<T | undefined> {
  return { ok: true, data };
}

export function validationFailed(error: z.ZodError): ActionResult<never> {
  const fieldErrors = z.flattenError(error).fieldErrors as Record<string, string[]>;
  const count = Object.keys(fieldErrors).length;
  return {
    ok: false,
    fieldErrors,
    formError: {
      title: messages.form.checkFields,
      description: count > 0 ? fieldsNeedAttention(count) : undefined,
    },
  };
}

export type AppErrorCode =
  | "EMAIL_UNAVAILABLE"
  | "INVALID_CREDENTIALS"
  | "WRONG_PASSWORD"
  | "CONFIRMATION_MISMATCH"
  | "PASSWORD_UNCHANGED"
  | "RATE_LIMITED"
  | "EXPENSE_NOT_FOUND"
  | "CATEGORY_UNAVAILABLE"
  | "CATEGORY_NAME_TAKEN"
  | "CATEGORY_IN_USE"
  | "CATEGORY_NOT_FOUND"
  | "DATE_IN_FUTURE";

/**
 * An expected domain failure with a message that is safe to show. Thrown from
 * the data layer and turned into an ActionResult by runAction().
 */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly field?: string;
  readonly title: string;
  readonly description?: string;

  constructor(
    code: AppErrorCode,
    options: { title: string; description?: string; field?: string },
  ) {
    super(options.title);
    this.name = "AppError";
    this.code = code;
    this.title = options.title;
    this.description = options.description;
    this.field = options.field;
  }

  toResult(): ActionResult<never> {
    return {
      ok: false,
      formError: { title: this.title, description: this.description },
      fieldErrors: this.field ? { [this.field]: [this.description ?? this.title] } : undefined,
    };
  }
}
