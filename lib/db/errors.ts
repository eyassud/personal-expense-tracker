import "server-only";
import mongoose from "mongoose";

/** True when a write broke a unique index. */
export function isDuplicateKey(error: unknown) {
  return (
    error instanceof mongoose.mongo.MongoServerError && error.code === 11000
  );
}
