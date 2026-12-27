import { expect, it } from "vitest";
import { z } from "zod";
import { fieldError, invalidInput } from "./result";

it("puts a single error under its field", () => {
  expect(fieldError("name", "Already used.")).toEqual({
    error: "Check the highlighted fields.",
    fieldErrors: { name: ["Already used."] },
  });
});

it("groups validation errors by field", () => {
  const schema = z.object({
    name: z.string().min(3, "Too short.").regex(/^\D*$/, "No digits."),
    email: z.string("Enter your email."),
    note: z.string(),
  });
  const { error } = schema.safeParse({ name: "1", note: "fine" });
  expect(invalidInput(error!)).toEqual({
    error: "Check the highlighted fields.",
    fieldErrors: {
      name: ["Too short.", "No digits."],
      email: ["Enter your email."],
    },
  });
});
