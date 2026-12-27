import "server-only";
import { hash, verify } from "@node-rs/argon2";

// OWASP's minimum for Argon2id, which is this library's default algorithm.
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password: string) => hash(password, OPTIONS);

let dummyHash: Promise<string> | undefined;

/** With no stored hash, does the same work and returns false. */
export async function verifyPassword(
  passwordHash: string | undefined,
  password: string,
) {
  const matches = await verify(
    passwordHash ?? (await (dummyHash ??= hashPassword("unused"))),
    password,
  );
  return passwordHash !== undefined && matches;
}
