import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const rateLimitSchema = new Schema(
  {
    // SHA-256 of what is being limited, so no email or IP address is stored.
    key: {
      type: String,
      required: true,
      immutable: true,
      match: [/^[0-9a-f]{64}$/, "Expected a SHA-256 hex digest."],
      unique: true,
    },
    count: { type: Number, required: true },
    // MongoDB removes expired counts with a delay, so reads must also check
    // this field.
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { strict: "throw", strictQuery: "throw" },
);

export type RateLimitFields = InferSchemaType<typeof rateLimitSchema>;

export const RateLimit =
  (mongoose.models.RateLimit as Model<RateLimitFields> | undefined) ??
  mongoose.model<RateLimitFields>("RateLimit", rateLimitSchema);
