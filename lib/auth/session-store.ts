import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { connectToDatabase } from "@/lib/db/connect";
import { Session } from "@/lib/db/models/session";

const MAX_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

const hash = (sid: string) => createHash("sha256").update(sid).digest("hex");

export async function createSession(userId: string) {
  await connectToDatabase();
  const sid = randomBytes(32).toString("base64url");
  await Session.create({
    userId,
    tokenHash: hash(sid),
    expiresAt: new Date(Date.now() + MAX_LIFETIME_MS),
  });
  return sid;
}

export async function isSessionActive(userId: unknown, sid: unknown) {
  if (typeof userId !== "string" || typeof sid !== "string") return false;
  await connectToDatabase();
  const session = await Session.exists({
    userId,
    tokenHash: hash(sid),
    // The TTL index deletes late, so check the expiry here too.
    expiresAt: { $gt: new Date() },
  });
  return session !== null;
}

export async function deleteSession(sid: unknown) {
  if (typeof sid !== "string") return;
  await connectToDatabase();
  await Session.deleteOne({ tokenHash: hash(sid) });
}

/** Call after a password change or when an account may be compromised. */
export async function deleteAllSessions(userId: string) {
  await connectToDatabase();
  await Session.deleteMany({ userId });
}
