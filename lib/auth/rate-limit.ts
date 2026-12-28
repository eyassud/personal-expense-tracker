import "server-only";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { connectToDatabase } from "@/lib/db/connect";
import { isDuplicateKey } from "@/lib/db/errors";
import { RateLimit } from "@/lib/db/models/rate-limit";

const MINUTE_MS = 60 * 1000;

const LIMITS = {
  loginEmail: { max: 5, windowMs: 15 * MINUTE_MS },
  loginIp: { max: 20, windowMs: 15 * MINUTE_MS },
  signUpIp: { max: 10, windowMs: 60 * MINUTE_MS },
};

type LimitName = keyof typeof LIMITS;

const hashKey = (name: LimitName, value: string) =>
  createHash("sha256").update(`${name}:${value}`).digest("hex");

/** Counts one attempt and returns whether it is within the limit. */
async function countAttempt(name: LimitName, value: string) {
  const { max, windowMs } = LIMITS[name];
  const key = hashKey(name, value);
  const now = new Date();
  const isCurrent = { $gt: ["$expiresAt", now] };

  // One atomic update, so simultaneous attempts cannot slip past the limit.
  const increment = () =>
    RateLimit.findOneAndUpdate(
      { key },
      [
        {
          $set: {
            count: { $cond: [isCurrent, { $add: ["$count", 1] }, 1] },
            expiresAt: {
              $cond: [
                isCurrent,
                "$expiresAt",
                new Date(now.getTime() + windowMs),
              ],
            },
          },
        },
      ],
      { upsert: true, returnDocument: "after", updatePipeline: true },
    ).lean();

  await connectToDatabase();
  await RateLimit.init(); // The unique index must exist before the upsert.
  const result = await increment().catch((error) => {
    // Two first attempts tried to create the same record: count again.
    if (isDuplicateKey(error)) return increment();
    throw error;
  });
  return result !== null && result.count <= max;
}

/**
 * Counts a login before its password is checked. Call `clearLoginAttempt` if
 * the password is right, so that only failures add up.
 */
export async function allowLogin(email: string, ip: string | null) {
  if (ip && !(await countAttempt("loginIp", ip))) return false;
  return countAttempt("loginEmail", email);
}

export async function clearLoginAttempt(email: string, ip: string | null) {
  await RateLimit.deleteOne({ key: hashKey("loginEmail", email) });
  if (ip) {
    // Only undo this attempt. Clearing the whole count would let someone with
    // one valid account keep guessing at others.
    await RateLimit.updateOne(
      { key: hashKey("loginIp", ip), count: { $gt: 0 } },
      { $inc: { count: -1 } },
    );
  }
}

export async function allowSignUp(ip: string | null) {
  return ip === null || countAttempt("signUpIp", ip);
}

/**
 * The visitor's IP address, or null when no trusted header is configured.
 * Visitors can send these headers themselves, so only read the one that the
 * host sets, and only its last entry: the one the nearest proxy added.
 */
export function getClientIp(headers: Headers) {
  const name = process.env.TRUSTED_IP_HEADER;
  const ip = name && headers.get(name)?.split(",").at(-1)?.trim();
  return ip && isIP(ip) ? ip : null;
}
