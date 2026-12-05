import { describe, expect, it } from "vitest";

import { formDataToObject } from "./form-data";

describe("formDataToObject", () => {
  it("turns string fields into a plain object", () => {
    const formData = new FormData();
    formData.set("email", "a@example.com");
    formData.set("password", "secret");
    expect(formDataToObject(formData)).toEqual({ email: "a@example.com", password: "secret" });
  });

  it("keeps the last value of a repeated non-array key", () => {
    const formData = new FormData();
    formData.append("name", "first");
    formData.append("name", "second");
    expect(formDataToObject(formData)).toEqual({ name: "second" });
  });

  it("collects every value of an array key", () => {
    const formData = new FormData();
    formData.append("tags", "a");
    formData.append("tags", "b");
    expect(formDataToObject(formData, { arrays: ["tags"] })).toEqual({ tags: ["a", "b"] });
  });

  it("defaults a missing array key to an empty array", () => {
    expect(formDataToObject(new FormData(), { arrays: ["tags"] })).toEqual({ tags: [] });
  });

  it("skips file values", () => {
    const formData = new FormData();
    formData.set("avatar", new Blob(["x"]), "avatar.png");
    formData.set("name", "Ada");
    expect(formDataToObject(formData)).toEqual({ name: "Ada" });
  });

  it("skips React's hidden $ACTION fields", () => {
    const formData = new FormData();
    formData.set("$ACTION_ID_abc", "");
    formData.set("$ACTION_REF_1", "");
    formData.set("email", "a@example.com");
    expect(formDataToObject(formData)).toEqual({ email: "a@example.com" });
  });
});
