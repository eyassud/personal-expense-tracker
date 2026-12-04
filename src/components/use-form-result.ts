"use client";

import { useEffect, useState, type RefObject } from "react";
import type { ZodType } from "zod";

import { messages } from "@/lib/validation/messages";
import { validationFailed, type ActionResult, type FormError } from "@/lib/validation/results";

type FailedResult = Extract<ActionResult<unknown>, { ok: false }>;

/**
 * Form error state shared by the auth and settings forms: client-side Zod
 * checks with the same schemas as the server, server results, and moving focus
 * to the first invalid field after a failed submit (docs/UI.md §7.1).
 */
export function useFormResult(formRef: RefObject<HTMLFormElement | null>) {
  const [failure, setFailure] = useState<FailedResult | null>(null);

  useEffect(() => {
    if (!failure?.fieldErrors) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [failure, formRef]);

  /** Validates with `schema`; on failure shows the errors and returns null. */
  function validate<T>(schema: ZodType<T>, values: unknown): T | null {
    const parsed = schema.safeParse(values);
    if (parsed.success) return parsed.data;
    setFailure(validationFailed(parsed.error) as FailedResult);
    return null;
  }

  return {
    formError: failure?.formError,
    fieldErrors: failure?.fieldErrors ?? {},
    validate,
    clear: () => setFailure(null),
    showResult: (result: ActionResult<unknown>) => setFailure(result.ok ? null : result),
    showError: (formError: FormError) => setFailure({ ok: false, formError }),
    showNetworkError: () =>
      setFailure({ ok: false, formError: { title: messages.form.network } }),
  };
}
