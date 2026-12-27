import { z } from "zod";

export type FieldErrors = Record<string, string[]>;

/** `error` is null when the action succeeded. */
export type ActionState = {
  error: string | null;
  fieldErrors?: FieldErrors;
};

export const CHECK_FIELDS = "Check the highlighted fields.";

export function fieldError(name: string, message: string): ActionState {
  return { error: CHECK_FIELDS, fieldErrors: { [name]: [message] } };
}

export function invalidInput(error: z.ZodError): ActionState {
  return {
    error: CHECK_FIELDS,
    fieldErrors: z.flattenError(error).fieldErrors as FieldErrors,
  };
}
