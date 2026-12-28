import "server-only";
import mongoose from "mongoose";

type ConnectionCache = { promise: Promise<typeof mongoose> | null };

// Kept on globalThis so dev reloads reuse the connection instead of opening
// a new one each time this module is re-evaluated.
const globalForDb = globalThis as typeof globalThis & {
  mongooseCache?: ConnectionCache;
};
const cache = (globalForDb.mongooseCache ??= { promise: null });

/**
 * Returns the shared Mongoose connection, opening it on first use.
 * Call this before any database operation.
 */
export function connectToDatabase(): Promise<typeof mongoose> {
  cache.promise ??= openConnection().catch((error) => {
    // Forget the failed attempt so the next call can retry.
    cache.promise = null;
    throw error;
  });
  return cache.promise;
}

async function openConnection() {
  // Checked here rather than at import so builds work without a database.
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set. See .env.example.");
  }
  // Mongoose skips schema validation on updates unless told otherwise.
  mongoose.set("runValidators", true);
  return mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
}
