import mongoose, { Types } from "mongoose";
import { describe, expect, it } from "vitest";
import { Expense } from "./expense";

/** The names of the invalid fields. */
async function invalidFields(fields: { amountMinor?: number; date?: Date }) {
  const expense = new Expense({
    userId: new Types.ObjectId(),
    categoryId: new Types.ObjectId(),
    amountMinor: 1250,
    date: new Date("2026-12-01T00:00:00Z"),
    ...fields,
  });
  const error = await expense.validate().catch((e: unknown) => e);
  if (error === undefined) return [];
  if (error instanceof mongoose.Error.ValidationError) {
    return Object.keys(error.errors);
  }
  throw error;
}

describe("amountMinor", () => {
  it.each([1, 1250, 100_000_000_000])("accepts %d", async (amountMinor) => {
    expect(await invalidFields({ amountMinor })).toEqual([]);
  });

  it.each([0, -1, 12.5, 100_000_000_001])("rejects %d", async (amountMinor) => {
    expect(await invalidFields({ amountMinor })).toEqual(["amountMinor"]);
  });
});

describe("date", () => {
  it.each(["2026-12-01T00:00:00Z", "1969-12-31T00:00:00Z"])(
    "accepts midnight UTC: %s",
    async (date) => {
      expect(await invalidFields({ date: new Date(date) })).toEqual([]);
    },
  );

  it.each(["2026-12-01T00:00:00.001Z", "2026-12-01T00:00:00+02:00"])(
    "rejects any other time: %s",
    async (date) => {
      expect(await invalidFields({ date: new Date(date) })).toEqual(["date"]);
    },
  );
});
