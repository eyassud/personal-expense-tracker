import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { getToken } from "next-auth/jwt";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { connectDB } from "@/lib/db/connect";
import { SessionModel } from "@/lib/db/models";
import { getAuthEnv } from "@/lib/env";

/**
 * Server-side session records that make NextAuth's JWT sessions revocable
 * (docs/auth.md §4.3, §6.3). The JWT carries `sub` (user id) and `sid`; the
 * database stores only sha256(sid).
 */

const DAY = 24 * 60 * 60 * 1000;

/** Absolute lifetime: a session never lasts longer than this after sign-in. */
export const SESSION_MAX_AGE_MS = 30 * DAY;
/** Idle limit: a session unused for this long is ended. */
const SESSION_IDLE_MS = 7 * DAY;
/** How often lastSeenAt is refreshed. */
const TOUCH_INTERVAL_MS = 15 * 60 * 1000;

export type VerifiedUser = { userId: string };

export function hashSessionId(sid: string): string {
  return createHash("sha256").update(sid).digest("hex");
}

/** Creates the record for a new sign-in and returns the raw session id for the JWT. */
export async function createSessionRecord(userId: string, userAgent?: string): Promise<string> {
  await connectDB();
  const sid = randomBytes(32).toString("hex");
  const now = new Date();
  await SessionModel.create({
    userId,
    tokenHash: hashSessionId(sid),
    expiresAt: new Date(now.getTime() + SESSION_MAX_AGE_MS),
    lastSeenAt: now,
    userAgent,
  });
  return sid;
}

export async function deleteSessionRecord(userId: string, sid: string): Promise<void> {
  await connectDB();
  await SessionModel.deleteOne({ userId, tokenHash: hashSessionId(sid) });
}

/** Signs a user out everywhere: every device fails its next requireUser(). */
export async function deleteAllSessionRecords(userId: string): Promise<void> {
  await connectDB();
  await SessionModel.deleteMany({ userId });
}

type TokenRequest = Parameters<typeof getToken>[0]["req"];

async function verifySession(): Promise<VerifiedUser | null> {
  // The same request shape next-auth's getServerSession builds in RSC mode.
  const [headerList, cookieStore] = await Promise.all([headers(), cookies()]);
  const req = {
    headers: Object.fromEntries(headerList),
    cookies: Object.fromEntries(cookieStore.getAll().map((c) => [c.name, c.value])),
  } as unknown as TokenRequest;
  const token = await getToken({ req, secret: getAuthEnv().NEXTAUTH_SECRET });
  if (!token?.sub || !token.sid) return null;

  await connectDB();
  // findByTokenHash already ignores records past expiresAt (absolute limit).
  const record = await SessionModel.findByTokenHash(hashSessionId(token.sid));
  if (!record || String(record.userId) !== token.sub) return null;

  const now = Date.now();
  const lastSeen = record.lastSeenAt?.getTime() ?? record.createdAt.getTime();
  if (now - lastSeen > SESSION_IDLE_MS) {
    await SessionModel.deleteOne({ _id: record._id, userId: record.userId });
    return null;
  }
  if (now - lastSeen > TOUCH_INTERVAL_MS) {
    await SessionModel.updateOne(
      { _id: record._id, userId: record.userId },
      { $set: { lastSeenAt: new Date(now) } },
    );
  }

  return { userId: token.sub };
}

/**
 * The verified user for this request, or a redirect to /sign-in. The only way
 * pages, actions and the data layer learn who the user is. Deduplicated per
 * request with React.cache; never cached across requests.
 */
export const requireUser = cache(async (): Promise<VerifiedUser> => {
  const user = await verifySession();
  if (!user) redirect("/sign-in");
  return user;
});

/** Like requireUser but returns null instead of redirecting (route handlers, auth pages). */
export const getVerifiedUser = cache(verifySession);

