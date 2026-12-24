import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const currencies = new Set(Intl.supportedValuesOf("currency"));

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address."],
      unique: true,
    },
    // Never the password itself. Queries must opt in with
    // `.select("+passwordHash")`.
    passwordHash: {
      type: String,
      required: true,
      maxlength: 255,
      select: false,
    },
    // Applies to all of the user's expenses. Amounts are not converted, so do
    // not change it once expenses exist.
    currency: {
      type: String,
      required: true,
      uppercase: true,
      default: "USD",
      validate: {
        validator: (code: string) => currencies.has(code),
        message: "Use a valid ISO 4217 currency code.",
      },
    },
  },
  { timestamps: true, strict: "throw", strictQuery: "throw" },
);

export type UserFields = InferSchemaType<typeof userSchema>;

export const User =
  (mongoose.models.User as Model<UserFields> | undefined) ??
  mongoose.model<UserFields>("User", userSchema);
