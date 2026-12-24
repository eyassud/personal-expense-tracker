import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { ownedByUser } from "../plugins/owned-by-user";

const categorySchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 50 },
    color: {
      type: String,
      required: true,
      lowercase: true,
      match: [/^#[0-9a-f]{6}$/, "Use a hex colour such as #16a34a."],
    },
    // Archive categories that have expenses instead of deleting them.
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true, strict: "throw", strictQuery: "throw" },
);

// Strength 2 ignores case, so "Food" and "food" are the same category.
categorySchema.index(
  { userId: 1, name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);
categorySchema.plugin(ownedByUser);

export type CategoryFields = InferSchemaType<typeof categorySchema>;

export const Category =
  (mongoose.models.Category as Model<CategoryFields> | undefined) ??
  mongoose.model<CategoryFields>("Category", categorySchema);
