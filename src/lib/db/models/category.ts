import {
  model,
  models,
  Schema,
  type HydratedDocument,
  type InferSchemaType,
  type Model,
  type UpdateQuery,
} from "mongoose";

import { ownedByUser } from "../plugins/owned-by-user";
import { toJSONDefaults } from "../plugins/to-json";

export const DEFAULT_CATEGORY_NAMES = [
  "Food & Dining",
  "Groceries",
  "Transport",
  "Housing",
  "Bills & Utilities",
  "Health",
  "Shopping",
  "Entertainment",
  "Other",
] as const;

export function toNameKey(name: string): string {
  return name.trim().toLowerCase();
}

const categorySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, maxlength: 50 },
    // Lowercased name, kept in sync automatically. Backs per-user uniqueness.
    nameKey: { type: String, required: true },
    // Categories used by expenses are archived, never hard-deleted.
    isArchived: { type: Boolean, required: true, default: false },
  },
  { timestamps: true, strict: true },
);

categorySchema.index({ userId: 1, nameKey: 1 }, { unique: true });
categorySchema.index({ userId: 1, isArchived: 1, name: 1 });

categorySchema.pre("validate", function () {
  if (typeof this.name === "string") this.nameKey = toNameKey(this.name);
});

// Keep nameKey in sync when a rename goes through an update query.
categorySchema.pre(
  ["findOneAndUpdate", "updateOne", "updateMany"],
  { document: false, query: true },
  function () {
    const update = this.getUpdate() as UpdateQuery<{ name?: string }> | null;
    if (!update || Array.isArray(update)) return;
    const name = update.$set?.name ?? update.name;
    if (typeof name === "string") {
      update.$set = { ...update.$set, nameKey: toNameKey(name) };
    }
  },
);

categorySchema.plugin(ownedByUser);
categorySchema.plugin(toJSONDefaults);

export type Category = InferSchemaType<typeof categorySchema>;
export type CategoryDocument = HydratedDocument<Category>;

export const CategoryModel =
  (models.Category as Model<Category> | undefined) ??
  model<Category>("Category", categorySchema);
