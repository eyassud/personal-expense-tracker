import "server-only";

import { randomBytes } from "node:crypto";

/**
 * The one place server logs are written (docs/errors-and-validation.md §4.4,
 * docs/SECURITY.md §8). Never pass passwords, tokens, session ids, cookies,
 * request bodies or connection strings in `context`.
 */

type LogContext = Record<string, string | number | boolean | null | undefined>;

const REFERENCE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newReference(): string {
  const bytes = randomBytes(6);
  let reference = "";
  for (const byte of bytes) reference += REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length];
  return reference;
}

/** Strips credentials from any connection string that ends up in an error message. */
function redact(text: string): string {
  return text.replace(/(mongodb(?:\+srv)?:\/\/)[^@/\s]+@/gi, "$1***@");
}

function write(level: "info" | "warn" | "error", payload: Record<string, unknown>): void {
  const line = JSON.stringify({ level, time: new Date().toISOString(), ...payload });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

/** Logs an unexpected error and returns a short reference to show the user. */
export function logServerError(error: unknown, context: LogContext = {}): string {
  const reference = newReference();
  const err = error instanceof Error ? error : new Error(String(error));
  write("error", {
    reference,
    ...context,
    error: {
      name: err.name,
      message: redact(err.message),
      stack: err.stack ? redact(err.stack) : undefined,
    },
  });
  return reference;
}

/** Logs a security-relevant event (sign-in, sign-out, password change, ...). */
export function logEvent(event: string, context: LogContext = {}): void {
  write(event.endsWith(".failed") || event.endsWith(".blocked") ? "warn" : "info", {
    event,
    ...context,
  });
}
