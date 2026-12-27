import mongoose from "mongoose";
import { expect, it } from "vitest";
import { isDuplicateKey } from "./errors";

const serverError = (code: number) =>
  new mongoose.mongo.MongoServerError({ message: "write failed", code });

it("recognises a broken unique index", () => {
  expect(isDuplicateKey(serverError(11000))).toBe(true);
});

it.each([
  ["another database error", serverError(121)],
  ["an object that only looks like one", { code: 11000 }],
  ["an ordinary error", new Error("E11000 duplicate key error")],
  ["nothing", undefined],
])("does not mistake %s for a duplicate", (_, error) => {
  expect(isDuplicateKey(error)).toBe(false);
});
