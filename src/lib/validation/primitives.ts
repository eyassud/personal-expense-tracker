import { z } from "zod";

import { messages } from "./messages";

/**
 * Shared field schemas. Isomorphic: no server-only imports, so client forms can
 * reuse them. Limits match the Mongoose schemas in src/lib/db/models.
 */

export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, { error: "Invalid id." });

export const email = z
  .string({ error: messages.email.required })
  .trim()
  .toLowerCase()
  .min(1, { error: messages.email.required })
  .max(254, { error: messages.email.tooLong })
  .pipe(z.email({ error: messages.email.invalid }));

/** A new password (sign-up, change password). Never trimmed or transformed. */
export const newPassword = z
  .string({ error: messages.password.required })
  .min(1, { error: messages.password.required })
  .min(12, { error: messages.password.tooShort })
  .max(128, { error: messages.password.tooLong });

/**
 * An existing password being checked. Only the upper bound applies, which also
 * caps hashing cost. Never trimmed.
 */
export const currentPassword = z
  .string({ error: messages.password.required })
  .min(1, { error: messages.password.required })
  .max(128, { error: messages.password.tooLong });

export const personName = z
  .string({ error: messages.name.required })
  .trim()
  .min(1, { error: messages.name.required })
  .max(100, { error: messages.name.tooLong });

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** IANA time zone, checked the same way as the User schema. Missing → "UTC". */
export const timezone = z
  .string()
  .trim()
  .max(100)
  .optional()
  .transform((value) => (value ? value : "UTC"))
  .refine(isValidTimeZone, { error: messages.timezone.invalid });
