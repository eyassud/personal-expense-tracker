import "server-only";

import { randomBytes } from "node:crypto";

import { hash, parseOptions, verify } from "@node-rs/argon2";

/**
 * Argon2id with the OWASP parameters (docs/auth.md §2): m = 19 MiB, t = 2,
 * p = 1. These are also the library defaults, and Argon2id is its default
 * algorithm (it ships `Algorithm` as a const enum, which isolatedModules can't
 * reference, so it is left implicit and checked numerically below).
 */
const PARAMS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;
const ARGON2ID = 2;

export function hashPassword(password: string): Promise<string> {
  return hash(password, PARAMS);
}

/** False for a wrong password or an unreadable hash; never throws. */
export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

/** True when a stored hash uses older parameters and should be replaced on sign-in. */
export function needsRehash(passwordHash: string): boolean {
  try {
    const options = parseOptions(passwordHash);
    return (
      Number(options.algorithm) !== ARGON2ID ||
      options.memoryCost !== PARAMS.memoryCost ||
      options.timeCost !== PARAMS.timeCost ||
      options.parallelism !== PARAMS.parallelism
    );
  } catch {
    return true;
  }
}

let dummyHash: Promise<string> | undefined;

/**
 * Verifies against a throwaway hash so an unknown email takes about as long as
 * a wrong password (no account enumeration by timing, docs/auth.md §6.2).
 */
export async function verifyAgainstDummy(password: string): Promise<false> {
  dummyHash ??= hashPassword(randomBytes(32).toString("hex"));
  await verifyPassword(await dummyHash, password);
  return false;
}
