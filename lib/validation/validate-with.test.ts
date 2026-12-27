import { expect, it } from "vitest";
import { z } from "zod";
import { validateWith } from "./validate-with";

const validate = validateWith(
  z.string().min(3, "Too short.").regex(/^\D*$/, "No digits."),
);

it("returns the first message for an invalid value", () => {
  expect(validate("1")).toBe("Too short.");
});

it("returns null for a valid value", () => {
  expect(validate("Ada")).toBeNull();
});
