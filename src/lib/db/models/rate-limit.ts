import {
  model,
  models,
  Schema,
  type HydratedDocument,
  type InferSchemaType,
  type Model,
} from "mongoose";

/**
 * Fixed-window counters for sign-in and sign-up throttling (docs/auth.md §7.3).
 * Keyed by a SHA-256 of the limit key (which may contain an email or IP), so
 * raw identifiers aren't stored. Not per-user data: no ownedByUser guard.
 * Written only by src/lib/auth/rate-limit.ts.
 */
const rateLimitSchema = new Schema(
  {
    keyHash: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
    count: { type: Number, required: true, default: 0, min: 0 },
    // End of the current window. MongoDB deletes the document after it.
    expiresAt: { type: Date, required: true },
  },
  { strict: true, versionKey: false },
);

rateLimitSchema.index({ keyHash: 1 }, { unique: true });
rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RateLimit = InferSchemaType<typeof rateLimitSchema>;
export type RateLimitDocument = HydratedDocument<RateLimit>;

export const RateLimitModel =
  (models.RateLimit as Model<RateLimit> | undefined) ??
  model<RateLimit>("RateLimit", rateLimitSchema);
