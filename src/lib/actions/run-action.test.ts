import { notFound, redirect } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { logServerError } from "@/lib/log";
import { messages } from "@/lib/validation/messages";
import { AppError, success } from "@/lib/validation/results";

import { runAction } from "./run-action";

vi.mock("@/lib/log", () => ({ logServerError: vi.fn(), logEvent: vi.fn() }));

beforeEach(() => {
  vi.mocked(logServerError).mockReturnValue("REF123");
});

describe("runAction", () => {
  it("passes a successful result through", async () => {
    await expect(runAction("test", async () => success({ id: "1" }))).resolves.toEqual({
      ok: true,
      data: { id: "1" },
    });
    expect(logServerError).not.toHaveBeenCalled();
  });

  it("passes a returned failure through", async () => {
    const failure = { ok: false as const, formError: { title: "Check the highlighted fields" } };
    await expect(runAction("test", async () => failure)).resolves.toBe(failure);
  });

  it("turns an AppError into its result without logging it", async () => {
    const result = await runAction("test", async () => {
      throw new AppError("WRONG_PASSWORD", {
        title: "Your current password is incorrect",
        description: "Enter your current password.",
        field: "currentPassword",
      });
    });
    expect(result).toEqual({
      ok: false,
      formError: {
        title: "Your current password is incorrect",
        description: "Enter your current password.",
      },
      fieldErrors: { currentPassword: ["Enter your current password."] },
    });
    expect(logServerError).not.toHaveBeenCalled();
  });

  it("rethrows redirect() so Next.js can handle it", async () => {
    await expect(
      runAction("test", async () => {
        redirect("/sign-in");
      }),
    ).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
    expect(logServerError).not.toHaveBeenCalled();
  });

  it("rethrows notFound() so Next.js can handle it", async () => {
    await expect(
      runAction("test", async () => {
        notFound();
      }),
    ).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    expect(logServerError).not.toHaveBeenCalled();
  });

  it("logs an unexpected error and returns a generic message with the reference", async () => {
    const error = new Error("E11000 duplicate key: mongodb://admin:pw@db/internal");
    const result = await runAction("changePassword", async () => {
      throw error;
    });

    expect(logServerError).toHaveBeenCalledWith(error, { action: "changePassword" });
    expect(result).toEqual({
      ok: false,
      formError: {
        title: messages.form.unexpectedTitle,
        description: messages.form.unexpectedDescription,
        reference: "REF123",
      },
    });
    expect(JSON.stringify(result)).not.toContain("E11000");
  });
});
