import {
  model,
  models,
  Schema,
  type HydratedDocument,
  type InferSchemaType,
  type Model,
} from "mongoose";

import { toJSONDefaults } from "../plugins/to-json";

const CURRENCIES = new Set(Intl.supportedValuesOf("currency"));

function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const userSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Invalid email address"],
    },
    // bcrypt/argon2 hash. Never loaded unless a query asks for "+passwordHash".
    passwordHash: { type: String, required: true, select: false },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    // Amounts are never converted: changing this only relabels existing expenses.
    currency: {
      type: String,
      required: true,
      uppercase: true,
      default: "USD",
      validate: {
        validator: (v: string) => CURRENCIES.has(v),
        message: "Unsupported currency code",
      },
    },
    timezone: {
      type: String,
      required: true,
      default: "UTC",
      validate: { validator: isValidTimeZone, message: "Invalid IANA time zone" },
    },
  },
  { timestamps: true, strict: true },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.plugin(toJSONDefaults);

export type User = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<User>;

export const UserModel =
  (models.User as Model<User> | undefined) ?? model<User>("User", userSchema);
