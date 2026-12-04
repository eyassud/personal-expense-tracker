import "server-only";

import { createHash } from "node:crypto";

import { connectDB } from "@/lib/db/connect";
import { RateLimitModel } from "@/lib/db/models";

/**
 * Fixed-window throttling backed by MongoDB (docs/auth.md §7.3). Keys are
 * hashed before storage. The only code that writes `rateLimits`.
 */

export type Limit = { limit: number; windowMs: number };

const MINUTE = 60_000;

export const LIMITS = {
  /** Failed sign-ins for one email from one IP. */
  signInPerEmailAndIp: { limit: 5, windowMs: 15 * MINUTE },
  /** Failed sign-ins from one IP, any email. */
  signInPerIp: { limit: 50, windowMs: 15 * MINUTE },
  /** Sign-up attempts from one IP. */
  signUpPerIp: { limit: 5, windowMs: 60 * MINUTE },
} as const satisfies Record<string, Limit>;

function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/** True when the key has used up its limit in the current window. Doesn't count a hit. */
export async function isLimited(key: string, { limit }: Limit): Promise<boolean> {
  await connectDB();
  const entry = await RateLimitModel.findOne({ keyHash: hashKey(key) }).lean();
  return !!entry && entry.expiresAt > new Date() && entry.count >= limit;
}

/** Counts one hit against the key. Returns true when the key is now over its limit. */
export async function hit(key: string, { limit, windowMs }: Limit): Promise<boolean> {
  await connectDB();
  const keyHash = hashKey(key);
  const now = new Date();
  const freshWindow = new Date(now.getTime() + windowMs);

  // Restart a window that has ended but hasn't been removed by the TTL monitor yet.
  await RateLimitModel.updateOne(
    { keyHash, expiresAt: { $lte: now } },
    { $set: { count: 0, expiresAt: freshWindow } },
  );

  const increment = () =>
    RateLimitModel.findOneAndUpdate(
      { keyHash },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: freshWindow } },
      { upsert: true, returnDocument: "after", lean: true },
    );

  let entry;
  try {
    entry = await increment();
  } catch (error) {
    // Two concurrent upserts for a new key: one wins the insert, retry the other.
    if ((error as { code?: number }).code !== 11000) throw error;
    entry = await increment();
  }
  return (entry?.count ?? 0) > limit;
}

/** Clears a key, e.g. after a successful sign-in. */
export async function clear(key: string): Promise<void> {
  await connectDB();
  await RateLimitModel.deleteOne({ keyHash: hashKey(key) });
}

export const rateLimitKeys = {
  signInEmailIp: (email: string, ip: string) => `signin:email-ip:${email}|${ip}`,
  signInIp: (ip: string) => `signin:ip:${ip}`,
  signUpIp: (ip: string) => `signup:ip:${ip}`,
};
