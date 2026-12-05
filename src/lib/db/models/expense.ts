import {
  model,
  models,
  Schema,
  type HydratedDocument,
  type InferSchemaType,
  type Model,
} from "mongoose";

import { ownedByUser } from "../plugins/owned-by-user";
import { toJSONDefaults } from "../plugins/to-json";

function isUtcMidnight(d: Date): boolean {
  return (
    d.getUTCHours() === 0 &&
    d.getUTCMinutes() === 0 &&
    d.getUTCSeconds() === 0 &&
    d.getUTCMilliseconds() === 0
  );
}

const expenseSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // Must belong to the same user: checked in the data layer before writes.
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    // Minor units (cents) in the user's currency.
    amount: {
      type: Number,
      required: true,
      min: 1,
      max: 1_000_000_000_00,
      validate: { validator: Number.isInteger, message: "Amount must be whole cents" },
    },
    // Calendar day of the expense, stored as UTC midnight of that day.
    date: {
      type: Date,
      required: true,
      validate: { validator: isUtcMidnight, message: "Date must be UTC midnight" },
    },
    description: { type: String, required: true, trim: true, maxlength: 200 },
    notes: { type: String, trim: true, maxlength: 1000 },
  },
  { timestamps: true, strict: true },
);

// List, pagination and month ranges.
expenseSchema.index({ userId: 1, date: -1, _id: -1 });
// Category filters, category totals, "is this category in use?".
expenseSchema.index({ userId: 1, categoryId: 1, date: -1 });

expenseSchema.plugin(ownedByUser);
expenseSchema.plugin(toJSONDefaults);

export type Expense = InferSchemaType<typeof expenseSchema>;
export type ExpenseDocument = HydratedDocument<Expense>;

export const ExpenseModel =
  (models.Expense as Model<Expense> | undefined) ??
  model<Expense>("Expense", expenseSchema);
