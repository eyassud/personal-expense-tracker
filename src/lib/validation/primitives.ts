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

/** Largest amount the Expense schema accepts, in cents (1,000,000,000.00). */
export const MAX_AMOUNT_CENTS = 1_000_000_000_00;

/** "12.34" → 1234. Parsed from the digits, never through floating point. */
function decimalToCents(value: string): number {
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

/**
 * Money as a decimal string ("12", "12.3", "12.34") → whole cents
 * (docs/data-mutations.md §4.2). The client never converts amounts itself.
 */
export const money = z
  .string({ error: messages.amount.required })
  .trim()
  .min(1, { error: messages.amount.required, abort: true })
  .regex(/^\d{1,10}(\.\d{1,2})?$/, { error: messages.amount.invalid })
  .transform(decimalToCents)
  .pipe(
    z
      .number()
      .int()
      .min(1, { error: messages.amount.tooSmall })
      .max(MAX_AMOUNT_CENTS, { error: messages.amount.tooLarge }),
  );

function isCalendarDay(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** A calendar day as "YYYY-MM-DD". Stays a string; the data layer turns it into UTC midnight. */
export const dateOnly = z
  .string({ error: messages.date.required })
  .trim()
  .min(1, { error: messages.date.required, abort: true })
  .regex(/^\d{4}-\d{2}-\d{2}$/, { error: messages.date.invalid, abort: true })
  .refine(isCalendarDay, { error: messages.date.invalid });

/** Optional free text: trimmed, and an empty value becomes undefined. */
export function optionalText(max: number, tooLong: string) {
  return z
    .string()
    .trim()
    .max(max, { error: tooLong })
    .optional()
    .transform((value) => (value ? value : undefined));
}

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
