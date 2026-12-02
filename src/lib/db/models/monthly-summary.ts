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

/**
 * Per-user, per-month expense totals. Written only by the helpers in
 * `src/lib/data/monthly-summaries.ts`; rebuildable from `expenses` at any time.
 */

const categoryTotalSchema = new Schema(
  {
    total: { type: Number, required: true, default: 0 },
    count: { type: Number, required: true, default: 0 },
  },
  { _id: false },
);

const monthlySummarySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // "YYYY-MM", taken from the expense's UTC calendar date.
    month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
    totalAmount: { type: Number, required: true, default: 0 },
    expenseCount: { type: Number, required: true, default: 0 },
    // Category id (hex string) -> totals. A Map so one $inc + upsert can
    // create a missing month or category entry.
    byCategory: { type: Map, of: categoryTotalSchema, default: () => new Map() },
    recomputedAt: { type: Date },
  },
  { timestamps: true, strict: true },
);

monthlySummarySchema.index({ userId: 1, month: 1 }, { unique: true });

monthlySummarySchema.plugin(ownedByUser);
monthlySummarySchema.plugin(toJSONDefaults);

export type MonthlySummary = InferSchemaType<typeof monthlySummarySchema>;
export type MonthlySummaryDocument = HydratedDocument<MonthlySummary>;

export const MonthlySummaryModel =
  (models.MonthlySummary as Model<MonthlySummary> | undefined) ??
  model<MonthlySummary>("MonthlySummary", monthlySummarySchema);
