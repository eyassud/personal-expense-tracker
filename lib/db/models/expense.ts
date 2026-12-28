import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { ownedByUser } from "../plugins/owned-by-user";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const expenseSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    // The schema cannot check ownership: confirm the category belongs to the
    // same user before saving.
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },
    // Whole minor units of the user's currency: 1250 is $12.50.
    amountMinor: {
      type: Number,
      required: true,
      min: 1,
      max: 100_000_000_000,
      validate: {
        validator: Number.isInteger,
        message: "Amount must be in whole minor units.",
      },
    },
    // A calendar day, stored as midnight UTC so time zones cannot move it.
    date: {
      type: Date,
      required: true,
      validate: {
        validator: (date: Date) => date.getTime() % MS_PER_DAY === 0,
        message: "Date must be midnight UTC.",
      },
    },
    description: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true, strict: "throw", strictQuery: "throw" },
);

// Recent expenses and monthly totals; _id keeps same-day ordering stable.
expenseSchema.index({ userId: 1, date: -1, _id: -1 });
// Expenses within one category.
expenseSchema.index({ userId: 1, categoryId: 1, date: -1 });
expenseSchema.plugin(ownedByUser);

export type ExpenseFields = InferSchemaType<typeof expenseSchema>;

export const Expense =
  (mongoose.models.Expense as Model<ExpenseFields> | undefined) ??
  mongoose.model<ExpenseFields>("Expense", expenseSchema);
