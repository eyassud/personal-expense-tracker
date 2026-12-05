import { describe, expect, it } from "vitest";
import { z } from "zod";

import { fieldsNeedAttention, messages } from "./messages";
import { AppError, idleResult, success, validationFailed } from "./results";

describe("success", () => {
  it("returns ok with no data", () => {
    expect(success()).toEqual({ ok: true, data: undefined });
  });

  it("returns ok with data", () => {
    expect(success({ id: "1" })).toEqual({ ok: true, data: { id: "1" } });
  });
});

describe("idleResult", () => {
  it("is a failed result with no errors", () => {
    expect(idleResult).toEqual({ ok: false });
  });
});

describe("fieldsNeedAttention", () => {
  it("uses the singular for one field", () => {
    expect(fieldsNeedAttention(1)).toBe("1 field needs attention.");
  });

  it("uses the plural for several fields", () => {
    expect(fieldsNeedAttention(3)).toBe("3 fields need attention.");
  });
});

describe("validationFailed", () => {
  const schema = z.object({
    email: z.string().min(1, { error: "Enter your email address." }),
    name: z.string().min(1, { error: "Enter your name." }),
  });

  it("returns field errors and a summary", () => {
    const parsed = schema.safeParse({ email: "", name: "" });
    expect(parsed.success).toBe(false);
    expect(validationFailed(parsed.error!)).toEqual({
      ok: false,
      fieldErrors: { email: ["Enter your email address."], name: ["Enter your name."] },
      formError: { title: messages.form.checkFields, description: "2 fields need attention." },
    });
  });

  it("counts one invalid field", () => {
    const parsed = schema.safeParse({ email: "", name: "Ada" });
    expect(validationFailed(parsed.error!).ok).toBe(false);
    expect(validationFailed(parsed.error!)).toMatchObject({
      formError: { description: "1 field needs attention." },
    });
  });

  it("leaves out the description when no field is to blame", () => {
    const refined = z.object({ a: z.string() }).refine(() => false, { error: "Form-level issue" });
    const parsed = refined.safeParse({ a: "x" });
    const result = validationFailed(parsed.error!);
    expect(result).toEqual({
      ok: false,
      fieldErrors: {},
      formError: { title: messages.form.checkFields, description: undefined },
    });
  });
});

describe("AppError", () => {
  it("carries its code and safe message", () => {
    const error = new AppError("WRONG_PASSWORD", {
      title: "Your current password is incorrect",
      description: "Enter your current password.",
      field: "currentPassword",
    });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("AppError");
    expect(error.code).toBe("WRONG_PASSWORD");
    expect(error.message).toBe("Your current password is incorrect");
  });

  it("turns into a result that highlights its field with the description", () => {
    const error = new AppError("WRONG_PASSWORD", {
      title: "Your current password is incorrect",
      description: "Enter your current password.",
      field: "currentPassword",
    });
    expect(error.toResult()).toEqual({
      ok: false,
      formError: {
        title: "Your current password is incorrect",
        description: "Enter your current password.",
      },
      fieldErrors: { currentPassword: ["Enter your current password."] },
    });
  });

  it("uses the title as the field error when there's no description", () => {
    const error = new AppError("EMAIL_UNAVAILABLE", { title: "Not available", field: "email" });
    expect(error.toResult()).toMatchObject({ fieldErrors: { email: ["Not available"] } });
  });

  it("has no field errors when no field is given", () => {
    const error = new AppError("RATE_LIMITED", {
      title: "Too many attempts",
      description: "Try again in a little while.",
    });
    expect(error.toResult()).toEqual({
      ok: false,
      formError: { title: "Too many attempts", description: "Try again in a little while." },
      fieldErrors: undefined,
    });
  });
});
