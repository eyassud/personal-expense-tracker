import mongoose, { Schema } from "mongoose";
import { describe, expect, it } from "vitest";

import { toJSONDefaults } from "./to-json";

const schema = new Schema({
  name: String,
  passwordHash: { type: String, select: false },
});
schema.plugin(toJSONDefaults);
const connection = mongoose.createConnection();
const TestModel = connection.model("ToJsonTest", schema);

describe("toJSONDefaults", () => {
  it("exposes id instead of _id and drops __v", () => {
    const doc = new TestModel({ name: "Ada" });
    const json = doc.toJSON() as Record<string, unknown>;
    expect(json.id).toBe(String(doc._id));
    expect(json).not.toHaveProperty("_id");
    expect(json).not.toHaveProperty("__v");
    expect(json.name).toBe("Ada");
  });

  it("never serializes passwordHash, even when it was loaded", () => {
    const doc = new TestModel({ name: "Ada", passwordHash: "$argon2id$secret" });
    expect(doc.passwordHash).toBe("$argon2id$secret");
    expect(doc.toJSON()).not.toHaveProperty("passwordHash");
    expect(JSON.stringify(doc)).not.toContain("argon2id");
  });
});
