import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const sessionSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
      index: true,
    },
    // SHA-256 of the cookie token, so a database leak exposes no usable
    // sessions.
    tokenHash: {
      type: String,
      required: true,
      immutable: true,
      match: [/^[0-9a-f]{64}$/, "Expected a SHA-256 hex digest."],
      unique: true,
    },
    // MongoDB removes expired sessions with a delay, so lookups must also
    // check this field.
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { timestamps: true, strict: "throw", strictQuery: "throw" },
);

export type SessionFields = InferSchemaType<typeof sessionSchema>;

export const Session =
  (mongoose.models.Session as Model<SessionFields> | undefined) ??
  mongoose.model<SessionFields>("Session", sessionSchema);
