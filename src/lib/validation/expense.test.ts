import { describe, expect, it } from "vitest";

import {
  createExpenseSchema,
  deleteExpenseSchema,
  expensesSearchSchema,
  updateExpenseSchema,
} from "./expense";
import { messages } from "./messages";

const EXPENSE_ID = "64b7f0c2a1b2c3d4e5f60720";
const CATEGORY_ID = "64b7f0c2a1b2c3d4e5f60730";

const validInput = {
  amount: "12.34",
  date: "2026-12-06",
  categoryId: CATEGORY_ID,
  description: "  Lunch  ",
  notes: "  with the team ",
};

type Result = { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } };

function messagesFor(result: Result, field: string) {
  return (result.error?.issues ?? [])
    .filter((issue) => issue.path[0] === field)
    .map((issue) => issue.message);
}

describe("createExpenseSchema", () => {
  it("turns valid input into what the data layer expects", () => {
    expect(createExpenseSchema.parse(validInput)).toEqual({
      amount: 1234,
      date: "2026-12-06",
      categoryId: CATEGORY_ID,
      description: "Lunch",
      notes: "with the team",
    });
  });

  it("allows notes to be missing", () => {
    const withoutNotes: Partial<typeof validInput> = { ...validInput };
    delete withoutNotes.notes;
    expect(createExpenseSchema.parse(withoutNotes).notes).toBeUndefined();
  });

  it("turns empty notes into undefined", () => {
    expect(createExpenseSchema.parse({ ...validInput, notes: "  " }).notes).toBeUndefined();
  });

  it("puts the friendly amount message on the amount field", () => {
    const result = createExpenseSchema.safeParse({ ...validInput, amount: "" });
    expect(messagesFor(result, "amount")).toEqual([messages.amount.required]);
  });

  it("puts the friendly date message on the date field", () => {
    const result = createExpenseSchema.safeParse({ ...validInput, date: "2026-02-30" });
    expect(messagesFor(result, "date")).toEqual([messages.date.invalid]);
  });

  it.each([undefined, "", "not-an-id", "64b7f0c2a1b2c3d4e5f6073"])(
    "asks for a category when categoryId is %j",
    (categoryId) => {
      const result = createExpenseSchema.safeParse({ ...validInput, categoryId });
      expect(messagesFor(result, "categoryId")).toEqual([messages.category.required]);
    },
  );

  it.each([undefined, "", "   "])("asks for a description when it is %j", (description) => {
    const result = createExpenseSchema.safeParse({ ...validInput, description });
    expect(messagesFor(result, "description")).toEqual([messages.description.required]);
  });

  it("accepts a 200-character description and rejects 201", () => {
    expect(createExpenseSchema.safeParse({ ...validInput, description: "a".repeat(200) }).success)
      .toBe(true);
    const result = createExpenseSchema.safeParse({ ...validInput, description: "a".repeat(201) });
    expect(messagesFor(result, "description")).toEqual([messages.description.tooLong]);
  });

  it("accepts 1000 characters of notes and rejects 1001", () => {
    expect(createExpenseSchema.safeParse({ ...validInput, notes: "a".repeat(1000) }).success).toBe(
      true,
    );
    const result = createExpenseSchema.safeParse({ ...validInput, notes: "a".repeat(1001) });
    expect(messagesFor(result, "notes")).toEqual([messages.notes.tooLong]);
  });

  it.each(["userId", "_id", "createdAt"])("rejects the unknown key %j", (key) => {
    const result = createExpenseSchema.safeParse({ ...validInput, [key]: "x" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.code).toBe("unrecognized_keys");
  });
});

describe("updateExpenseSchema", () => {
  it("parses the id along with the expense fields", () => {
    expect(updateExpenseSchema.parse({ ...validInput, id: EXPENSE_ID })).toEqual({
      id: EXPENSE_ID,
      amount: 1234,
      date: "2026-12-06",
      categoryId: CATEGORY_ID,
      description: "Lunch",
      notes: "with the team",
    });
  });

  it.each([undefined, "", "nope"])("rejects the id %j", (id) => {
    expect(updateExpenseSchema.safeParse({ ...validInput, id }).success).toBe(false);
  });

  it("rejects a userId in the input", () => {
    const result = updateExpenseSchema.safeParse({ ...validInput, id: EXPENSE_ID, userId: "x" });
    expect(result.success).toBe(false);
  });
});

describe("deleteExpenseSchema", () => {
  it("accepts an id", () => {
    expect(deleteExpenseSchema.parse({ id: EXPENSE_ID })).toEqual({ id: EXPENSE_ID });
  });

  it.each([{}, { id: "" }, { id: "nope" }, { id: EXPENSE_ID, userId: EXPENSE_ID }])(
    "rejects %j",
    (input) => {
      expect(deleteExpenseSchema.safeParse(input).success).toBe(false);
    },
  );
});

describe("expensesSearchSchema", () => {
  it("passes a cursor through", () => {
    expect(expensesSearchSchema.parse({ cursor: "abc" })).toEqual({ cursor: "abc" });
  });

  it("leaves a missing cursor undefined", () => {
    expect(expensesSearchSchema.parse({})).toEqual({});
  });

  it.each([["a".repeat(201)], [["a", "b"]], [42]])(
    "falls back to no cursor for the invalid value %j",
    (cursor) => {
      expect(expensesSearchSchema.parse({ cursor }).cursor).toBeUndefined();
    },
  );

  it("ignores other search params", () => {
    expect(expensesSearchSchema.safeParse({ cursor: "abc", sort: "date-asc" }).success).toBe(true);
  });
});
